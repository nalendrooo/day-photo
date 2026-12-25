import 'server-only';
import { defaultShots, MAX_SHOTS, type CustomFrame, type Rect } from '@/lib/types';

export type FrameRow = {
  id: string;
  name: string;
  width: number;
  height: number;
  holes: Rect[];
  shots: number[] | null;
  created_at: Date;
};

export const FRAME_COLUMNS = 'id, name, width, height, holes, shots, created_at';

export const toFrame = (r: FrameRow): CustomFrame => ({
  id: r.id,
  name: r.name,
  width: r.width,
  height: r.height,
  holes: r.holes,
  shots: r.shots?.length ? r.shots : defaultShots(r.holes.length),
  src: `/api/frames/${r.id}/image`,
  at: new Date(r.created_at).getTime(),
});

/** Validasi pilihan jumlah foto: bilangan bulat unik 1..min(lubang, MAX_SHOTS), minimal satu. */
export function parseShots(v: unknown, holes: number): number[] | string {
  if (!Array.isArray(v) || v.length < 1) return 'Pilih minimal satu jumlah foto.';
  const max = Math.min(holes, MAX_SHOTS);
  const out = [...new Set(v)];
  if (!out.every(n => Number.isInteger(n) && n >= 1 && n <= max)) {
    return `Jumlah foto harus 1–${max} (frame ini punya ${holes} lubang).`;
  }
  return (out as number[]).sort((a, b) => a - b);
}

export function parseName(v: unknown): string | null {
  return typeof v === 'string' && v.trim() && v.trim().length <= 40 ? v.trim() : null;
}
