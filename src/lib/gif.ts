import { applyPalette, GIFEncoder, quantize } from 'gifenc';
import { coverDraw, loadFrameImage, photoMap } from './strip';
import type { CustomFrame } from './types';

const W = 480;
const H = 360;

const loadImg = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('Foto tidak bisa dimuat.'));
    i.src = src;
  });

export type GifOpts = {
  /** CSS filter yang dibakar ke tiap frame (mis. filter hasil). */
  filter?: string;
  /** Lama tiap foto tampil, ms. */
  delay?: number;
};

/** Buat GIF animasi (loop selamanya) dari foto-foto hasil. */
export async function makeGif(photos: string[], { filter = 'none', delay = 600 }: GifOpts = {}): Promise<Blob> {
  const imgs = await Promise.all(photos.map(loadImg));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const gif = GIFEncoder();

  imgs.forEach((img, i) => {
    ctx.save();
    ctx.filter = filter;
    coverDraw(ctx, img, 0, 0, W, H);
    ctx.restore();

    // Label brutalist kecil: merek + nomor foto.
    ctx.font = '900 18px "Arial Black", Impact, sans-serif';
    const label = `DDAYSBOOTH  ${i + 1}/${imgs.length}`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = '#000';
    ctx.fillRect(14, H - 44, tw + 24, 32);
    ctx.fillStyle = '#ffe600';
    ctx.fillRect(10, H - 48, tw + 24, 32);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, H - 48, tw + 24, 32);
    ctx.fillStyle = '#000';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 22, H - 31);

    const { data } = ctx.getImageData(0, 0, W, H);
    const palette = quantize(data, 256); // palet per frame → warna lebih akurat
    gif.writeFrame(applyPalette(data, palette), W, H, { palette, delay, repeat: 0 });
  });

  gif.finish();
  return new Blob([gif.bytes()], { type: 'image/gif' });
}

// Batas ukuran GIF dalam frame (strip bisa 1200×3600 → terlalu berat untuk GIF).
const FRAMED_MAX_W = 420;
const FRAMED_MAX_H = 1100;

/**
 * GIF "dalam frame": tiap frame animasi adalah strip utuh, dan foto-foto bergiliran
 * pindah lubang (lubang j menampilkan foto (urutan awal + k) mod n pada frame ke-k).
 */
export async function makeFramedGif(photos: string[], frame: CustomFrame, { filter = 'none', delay = 600 }: GifOpts = {}): Promise<Blob> {
  const [imgs, overlay] = await Promise.all([Promise.all(photos.map(loadImg)), loadFrameImage(frame)]);
  const s = Math.min(1, FRAMED_MAX_W / frame.width, FRAMED_MAX_H / frame.height);
  const w = Math.round(frame.width * s);
  const h = Math.round(frame.height * s);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const n = imgs.length;
  const map = photoMap(frame.holes, n);
  const gif = GIFEncoder();

  for (let k = 0; k < n; k++) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    frame.holes.forEach((r, j) => {
      const x = r.x * s, y = r.y * s, rw = r.w * s, rh = r.h * s;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, rw, rh);
      ctx.clip();
      ctx.filter = filter;
      coverDraw(ctx, imgs[(map[j] + k) % n], x, y, rw, rh);
      ctx.restore();
    });
    ctx.drawImage(overlay, 0, 0, w, h);

    const { data } = ctx.getImageData(0, 0, w, h);
    const palette = quantize(data, 256);
    gif.writeFrame(applyPalette(data, palette), w, h, { palette, delay, repeat: 0 });
  }

  gif.finish();
  return new Blob([gif.bytes()], { type: 'image/gif' });
}
