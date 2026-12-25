import { FILTERS, type CustomFrame, type FilterId, type Rect } from './types';

const loadImg = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });

const frameImgs: Record<string, Promise<HTMLImageElement>> = {};
/** Gambar PNG frame (di-cache per URL). */
export function loadFrameImage(f: CustomFrame): Promise<HTMLImageElement> {
  return (frameImgs[f.src] ??= loadImg(f.src));
}

/** Ukuran kanvas strip dan posisi slot foto untuk sebuah frame. */
export function stripLayout(f: CustomFrame): { width: number; height: number; slots: Rect[] } {
  return { width: f.width, height: f.height, slots: f.holes };
}

export function coverDraw(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLVideoElement,
  x: number, y: number, w: number, h: number,
) {
  const iw = img instanceof HTMLVideoElement ? img.videoWidth : img.naturalWidth;
  const ih = img instanceof HTMLVideoElement ? img.videoHeight : img.naturalHeight;
  const s = Math.max(w / iw, h / ih);
  const sw = w / s, sh = h / s;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

/**
 * Foto ke-berapa yang mengisi tiap lubang, bila ada `n` foto.
 * - n ≥ lubang: satu foto per lubang.
 * - Frame berkolom (mis. 2 strip berdampingan × 3 baris) dan n = jumlah baris:
 *   tiap kolom mendapat urutan foto yang sama → strip kembar yang bisa digunting.
 * - Selain itu: foto diulang berurutan.
 */
export function photoMap(slots: Rect[], n: number): number[] {
  if (n <= 0) return slots.map(() => -1);
  if (n >= slots.length) return slots.map((_, i) => i);

  // Kelompokkan lubang per kolom berdasarkan titik tengah horizontal.
  const order = slots.map((r, i) => ({ i, cx: r.x + r.w / 2, cy: r.y + r.h / 2, w: r.w })).sort((a, b) => a.cx - b.cx);
  const cols: (typeof order)[] = [];
  for (const s of order) {
    const col = cols[cols.length - 1];
    if (col && Math.abs(s.cx - col[0].cx) < Math.min(s.w, col[0].w) / 2) col.push(s);
    else cols.push([s]);
  }
  if (cols.length > 1 && cols.every(c => c.length === n)) {
    const map = new Array<number>(slots.length);
    for (const c of cols) c.sort((a, b) => a.cy - b.cy).forEach((s, row) => { map[s.i] = row; });
    return map;
  }
  return slots.map((_, i) => i % n);
}

type RenderOpts = {
  /** Jumlah foto yang direncanakan (default = photos.length). Lubang untuk foto yang belum ada → abu-abu. */
  count?: number;
  /** Format keluaran: 'jpeg' (default, untuk disimpan) atau 'png' (unduhan lossless). */
  format?: 'jpeg' | 'png';
};

/** Render strip: foto di tiap lubang (dengan filter), lalu PNG frame ditumpuk di atasnya. */
export async function renderStrip(photos: string[], frame: CustomFrame, filterId: FilterId, opts: RenderOpts = {}): Promise<string> {
  const count = opts.count ?? photos.length;
  const filter = FILTERS.find(f => f.id === filterId) ?? FILTERS[0];
  const canvas = document.createElement('canvas');
  canvas.width = frame.width;
  canvas.height = frame.height;
  const ctx = canvas.getContext('2d')!;
  // JPEG tidak punya transparansi → latar putih. PNG: area di luar frame dibiarkan transparan.
  if (opts.format !== 'png') {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, frame.width, frame.height);
  }

  const imgs = await Promise.all(photos.map(loadImg));
  const map = photoMap(frame.holes, count);
  frame.holes.forEach((r, i) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    ctx.filter = filter.css;
    const img = imgs[map[i]];
    if (img) coverDraw(ctx, img, r.x, r.y, r.w, r.h);
    else { ctx.fillStyle = '#ccc'; ctx.fillRect(r.x, r.y, r.w, r.h); }
    ctx.restore();
  });

  ctx.drawImage(await loadFrameImage(frame), 0, 0, frame.width, frame.height);
  return opts.format === 'png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * Gambar video kamera (dicerminkan, seperti hasil jepretan) ke dalam satu slot strip,
 * lalu tumpuk lagi PNG frame di area slot itu. Dipanggil tiap frame animasi.
 */
export function drawLiveSlot(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  frame: CustomFrame,
  overlay: HTMLImageElement | null,
  r: Rect,
) {
  if (!video.videoWidth) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  ctx.save();
  ctx.translate(r.x * 2 + r.w, 0);
  ctx.scale(-1, 1);
  coverDraw(ctx, video, r.x, r.y, r.w, r.h);
  ctx.restore();
  if (overlay) ctx.drawImage(overlay, 0, 0, frame.width, frame.height);
  ctx.restore();
}

export function grabFrame(video: HTMLVideoElement): string {
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 720;
  const ctx = c.getContext('2d')!;
  ctx.translate(c.width, 0);
  ctx.scale(-1, 1);
  coverDraw(ctx, video, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.92);
}
