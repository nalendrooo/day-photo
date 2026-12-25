import { upload } from '@vercel/blob/client';
import { api } from './api';
import { coverDraw } from './strip';

/**
 * Live Photo ala iOS: selama kamera menyala, frame kamera ±3.5 detik terakhir disimpan di memori.
 * Saat jepret, diambil 1.5 detik SEBELUM + 1.5 detik SESUDAH → klip video pendek.
 */
export const LIVE_FPS = 24;
const PRE_MS = 1500;
const POST_MS = 1500;
const KEEP_MS = PRE_MS + POST_MS + 600;
const W = 960;
const H = 720; // 4:3, sama dengan foto hasil jepretan
/** Frame disimpan sebagai JPEG (±60 KB) — bukan kanvas mentah (±2.7 MB) — agar resolusi tinggi tetap hemat memori. */
const FRAME_QUALITY = 0.88;
const CLIP_BITRATE = 5_000_000;

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

const MIME_CANDIDATES = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

/** Format video yang bisa direkam browser ini (mp4 diutamakan agar bisa diputar di mana saja). */
export function pickMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  return MIME_CANDIDATES.find(t => MediaRecorder.isTypeSupported(t)) ?? null;
}

export const liveSupported = () =>
  typeof window !== 'undefined' && !!pickMime() && typeof HTMLCanvasElement.prototype.captureStream === 'function';

export const videoExt = (type: string) => (type.includes('mp4') ? 'mp4' : 'webm');

/** Penyangga bergulir berisi frame kamera terbaru (sudah dicerminkan & dipotong 4:3, disimpan sebagai JPEG). */
export class LiveBuffer {
  private frames: { t: number; b: Blob }[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private pending = 0;

  constructor(private video: HTMLVideoElement) {}

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.grab(), 1000 / LIVE_FPS);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.frames = [];
  }

  private grab() {
    const v = this.video;
    // Lewati frame bila encoder JPEG masih tertinggal (perangkat lambat) daripada menumpuk antrean.
    if (!v.videoWidth || this.pending > 3) return;
    const c = (this.canvas ??= Object.assign(document.createElement('canvas'), { width: W, height: H }));
    const ctx = c.getContext('2d')!;
    ctx.setTransform(-1, 0, 0, 1, W, 0); // cermin, seperti pratinjau kamera
    coverDraw(ctx, v, 0, 0, W, H);
    const t = performance.now();
    this.pending++;
    // toBlob menyalin isi kanvas saat dipanggil, jadi kanvas aman dipakai ulang untuk frame berikutnya.
    c.toBlob(b => {
      this.pending--;
      if (!b || !this.timer) return;
      this.frames.push({ t, b });
      this.frames.sort((x, y) => x.t - y.t);
      const now = performance.now();
      while (this.frames.length && now - this.frames[0].t > KEEP_MS) this.frames.shift();
    }, 'image/jpeg', FRAME_QUALITY);
  }

  /**
   * Frame di sekitar momen jepret `t` (dari performance.now()).
   * Selesai ±1.5 detik setelah jepret, setelah frame "sesudah" terkumpul.
   */
  async capture(t: number): Promise<Blob[]> {
    await sleep(POST_MS + 250);
    return this.frames.filter(f => f.t >= t - PRE_MS && f.t <= t + POST_MS).map(f => f.b);
  }
}

/** Susun frame jadi video pendek dengan MediaRecorder (berjalan real-time, ±3 detik). */
export async function encodeClip(frames: Blob[]): Promise<Blob | null> {
  const mime = pickMime();
  if (!mime || frames.length < 4) return null;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  // Dekode satu frame di depan agar pemutaran tetap pada tempo LIVE_FPS.
  let next = createImageBitmap(frames[0]);
  const first = await next;
  ctx.drawImage(first, 0, 0);

  const stream = c.captureStream(LIVE_FPS);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: CLIP_BITRATE });
  const chunks: Blob[] = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise(r => { rec.onstop = r; });

  rec.start();
  for (let i = 0; i < frames.length; i++) {
    const bmp = await next;
    if (i + 1 < frames.length) next = createImageBitmap(frames[i + 1]);
    ctx.drawImage(bmp, 0, 0);
    bmp.close();
    await sleep(1000 / LIVE_FPS);
  }
  rec.stop();
  await stopped;
  stream.getTracks().forEach(t => t.stop());
  return chunks.length ? new Blob(chunks, { type: mime.split(';')[0] }) : null;
}

/** Unggah klip langsung ke Vercel Blob lalu daftarkan URL-nya ke hasil. */
export async function uploadClip(resultId: string, index: number, clip: Blob) {
  const blob = await upload(`live/${resultId}/${index}.${videoExt(clip.type)}`, clip, {
    access: 'private', // store privat: dibaca lewat /api/results/<id>/clip/… yang memeriksa hak akses
    handleUploadUrl: '/api/live/upload',
    clientPayload: JSON.stringify({ resultId, index }),
    contentType: clip.type,
  });
  await api(`/api/results/${resultId}/clips`, { method: 'POST', json: { index, url: blob.url } });
}

/** Rekam isi kanvas selama `ms` jadi video (untuk unduhan Live strip). */
export async function recordCanvas(canvas: HTMLCanvasElement, ms: number, fps = 30): Promise<Blob | null> {
  const mime = pickMime();
  if (!mime) return null;
  const stream = canvas.captureStream(fps);
  // Bitrate menyesuaikan ukuran kanvas (±0.15 bit/piksel/frame), minimal 6 Mbps.
  const bitrate = Math.max(6_000_000, Math.round(canvas.width * canvas.height * fps * 0.15));
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate });
  const chunks: Blob[] = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise(r => { rec.onstop = r; });
  rec.start();
  await sleep(ms);
  rec.stop();
  await stopped;
  stream.getTracks().forEach(t => t.stop());
  return chunks.length ? new Blob(chunks, { type: mime.split(';')[0] }) : null;
}
