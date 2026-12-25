import { api } from './api';
import { renderStrip } from './strip';
import { frameRef, type CustomFrame, type FilterId, type FrameRef, type Result, type ResultSummary } from './types';

const MAX_SIDE = 1280;

/** Perkecil foto (mis. unggahan kamera HP) jadi JPEG ≤1280px agar muat dikirim ke server. */
export async function normalizePhoto(src: string): Promise<string> {
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('Foto tidak bisa dibaca.'));
    i.src = src;
  });
  const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.9);
}

/** Render strip dengan frame pilihan lalu simpan hasil ke akun user. Mengembalikan id hasil. */
export async function createResult(photos: string[], frame: CustomFrame): Promise<string> {
  const filter: FilterId = 'none';
  const strip = await renderStrip(photos, frame, filter);
  const { id } = await api<{ id: string }>('/api/results', {
    method: 'POST',
    json: { photos, strip, frame: frameRef(frame), filter },
  });
  return id;
}

export const listResults = () => api<ResultSummary[]>('/api/results');
export const getResult = (id: string) => api<Result>(`/api/results/${id}`);
export const updateResult = (id: string, patch: { frame?: FrameRef; filter?: FilterId; strip?: string; isPublic?: boolean }) =>
  api<Result>(`/api/results/${id}`, { method: 'PATCH', json: patch });
export const deleteResult = (id: string) => api<void>(`/api/results/${id}`, { method: 'DELETE' });
