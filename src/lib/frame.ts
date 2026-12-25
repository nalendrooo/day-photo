import { api } from './api';
import type { AdminFrame, CustomFrame, FrameDraft, Rect } from './types';

const MAX_W = 1200;
const MAX_H = 3600;
const MAX_BYTES = 3.5 * 1024 * 1024; // sama dengan batas di /api/frames
const SCAN = 300;          // resolusi sisi terpanjang saat memindai lubang
const ALPHA_CUT = 128;     // piksel dengan alpha < ini dianggap transparan
const MIN_HOLE = 0.015;    // lubang minimal 1.5% luas gambar

export class FrameError extends Error {
  name = 'FrameError';
}

const loadImg = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new FrameError('File gambar tidak bisa dibaca.'));
    i.src = src;
  });

const readFile = (f: File) =>
  new Promise<string>((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result as string);
    fr.onerror = () => rej(new FrameError('File tidak bisa dibaca.'));
    fr.readAsDataURL(f);
  });

/**
 * Cari area transparan (lubang foto) pada frame, urut atas→bawah lalu kiri→kanan.
 * Area transparan yang menyentuh tepi gambar dianggap LATAR (mis. frame berbentuk bebas
 * dengan sekeliling transparan), bukan lubang — kecuali bila tidak ada lubang lain sama sekali
 * (frame lama yang fotonya memang sampai ke tepi).
 */
export function detectHoles(img: HTMLImageElement | HTMLCanvasElement, width: number, height: number): Rect[] {
  const s = Math.min(1, SCAN / Math.max(width, height));
  const w = Math.max(1, Math.round(width * s));
  const h = Math.max(1, Math.round(height * s));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  const seen = new Uint8Array(w * h);
  const clear = (i: number) => data[i * 4 + 3] < ALPHA_CUT;
  const holes: Rect[] = [];
  const edgeHoles: Rect[] = [];
  const stack: number[] = [];

  for (let start = 0; start < w * h; start++) {
    if (seen[start] || !clear(start)) continue;
    let minX = w, minY = h, maxX = 0, maxY = 0, area = 0;
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w, y = (p - x) / w;
      area++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const next = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
      for (const n of next) if (n >= 0 && !seen[n] && clear(n)) { seen[n] = 1; stack.push(n); }
    }
    if (area < w * h * MIN_HOLE) continue;
    const touchesEdge = minX === 0 || minY === 0 || maxX === w - 1 || maxY === h - 1;
    // Lebarkan 1px hasil scan agar tidak ada celah di tepi; frame menutupi kelebihannya.
    const x0 = Math.max(0, (minX - 1) / s), y0 = Math.max(0, (minY - 1) / s);
    const x1 = Math.min(width, (maxX + 2) / s), y1 = Math.min(height, (maxY + 2) / s);
    (touchesEdge ? edgeHoles : holes).push({ x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0) });
  }
  const found = holes.length ? holes : edgeHoles;

  const rowTol = height * 0.02;
  return found.sort((a, b) => (Math.abs(a.y - b.y) > rowTol ? a.y - b.y : a.x - b.x));
}

/** Ubah file PNG yang diunggah menjadi draft frame siap dikirim ke server. */
export async function createFrameDraft(file: File): Promise<FrameDraft> {
  if (!/^image\/(png|webp)$/.test(file.type)) {
    throw new FrameError('Frame harus PNG (atau WebP) dengan area transparan untuk foto.');
  }
  const img = await loadImg(await readFile(file));
  const k = Math.min(1, MAX_W / img.naturalWidth, MAX_H / img.naturalHeight);
  const width = Math.round(img.naturalWidth * k);
  const height = Math.round(img.naturalHeight * k);

  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  c.getContext('2d')!.drawImage(img, 0, 0, width, height);

  const holes = detectHoles(c, width, height);
  if (!holes.length) {
    throw new FrameError('Tidak ada area transparan di frame ini. Kosongkan (transparan) bagian tempat foto.');
  }

  const src = c.toDataURL('image/png');
  if (src.length * 0.75 > MAX_BYTES) {
    throw new FrameError('Frame terlalu besar (maks 3.5MB). Perkecil ukuran atau kompres PNG-nya.');
  }

  return {
    name: file.name.replace(/\.[^.]+$/, '').slice(0, 24) || 'FRAME',
    src,
    width,
    height,
    holes,
  };
}

export const listFrames = () => api<CustomFrame[]>('/api/frames');

/** Admin: semua frame termasuk yang dihapus, dengan jumlah pemakaian. */
export const listAllFrames = () => api<AdminFrame[]>('/api/frames?all=1');

/** Satu frame, juga yang sudah dihapus (untuk hasil lama). */
export const getFrame = (id: string) => api<CustomFrame>(`/api/frames/${id}`);

export const uploadFrame = (draft: FrameDraft & { shots: number[]; group: string | null }) =>
  api<CustomFrame>('/api/frames', { method: 'POST', json: draft });

export const updateFrame = (id: string, patch: { name?: string; group?: string | null; shots?: number[]; deleted?: false }) =>
  api<CustomFrame>(`/api/frames/${id}`, { method: 'PATCH', json: patch });

export const removeFrame = (id: string) => api<void>(`/api/frames/${id}`, { method: 'DELETE' });
