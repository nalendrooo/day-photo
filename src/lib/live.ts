import { upload } from '@vercel/blob/client';
import { api } from './api';
import { coverDraw } from './strip';

/**
 * Live Photo ala iOS: selama kamera menyala, frame kamera ±3.5 detik terakhir disimpan di memori.
 * Saat jepret, diambil 1.5 detik SEBELUM + 1.5 detik SESUDAH → klip video pendek.
 */
export const LIVE_FPS = 12;
const PRE_MS = 1500;
const POST_MS = 1500;
const KEEP_MS = PRE_MS + POST_MS + 600;
const W = 480;
const H = 360; // 4:3, sama dengan foto hasil jepretan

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

/** Penyangga bergulir berisi frame kamera terbaru (sudah dicerminkan & dipotong 4:3). */
export class LiveBuffer {
  private frames: { t: number; c: HTMLCanvasElement }[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;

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
    if (!v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
    coverDraw(ctx, v, 0, 0, W, H);
    const now = performance.now();
    this.frames.push({ t: now, c });
    while (this.frames.length && now - this.frames[0].t > KEEP_MS) this.frames.shift();
  }

  /**
   * Frame di sekitar momen jepret `t` (dari performance.now()).
   * Selesai ±1.5 detik setelah jepret, setelah frame "sesudah" terkumpul.
   */
  async capture(t: number): Promise<HTMLCanvasElement[]> {
    await sleep(POST_MS + 150);
    return this.frames.filter(f => f.t >= t - PRE_MS && f.t <= t + POST_MS).map(f => f.c);
  }
}

/** Susun frame jadi video pendek dengan MediaRecorder (berjalan real-time, ±3 detik). */
export async function encodeClip(frames: HTMLCanvasElement[]): Promise<Blob | null> {
  const mime = pickMime();
  if (!mime || frames.length < 4) return null;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(frames[0], 0, 0);

  const stream = c.captureStream(LIVE_FPS);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1_500_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise(r => { rec.onstop = r; });

  rec.start();
  for (const f of frames) {
    ctx.drawImage(f, 0, 0);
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
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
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
