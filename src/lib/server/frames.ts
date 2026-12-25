import 'server-only';
import type postgres from 'postgres';
import { defaultShots, MAX_SHOTS, type CustomFrame, type Rect } from '@/lib/types';

export type FrameRow = {
  id: string;
  name: string;
  width: number;
  height: number;
  holes: Rect[];
  shots: number[] | null;
  created_at: Date;
  deleted_at: Date | null;
  group_name: string | null;
};

export const FRAME_COLUMNS = 'id, name, width, height, holes, shots, created_at, deleted_at, group_name';
/** Sama, dengan alias tabel `f.` (untuk query yang join ke tabel lain). */
export const FRAME_COLUMNS_F = FRAME_COLUMNS.split(', ').map(c => `f.${c}`).join(', ');

export const toFrame = (r: FrameRow): CustomFrame => ({
  id: r.id,
  name: r.name,
  group: r.group_name,
  width: r.width,
  height: r.height,
  holes: r.holes,
  shots: r.shots?.length ? r.shots : defaultShots(r.holes.length),
  src: `/api/frames/${r.id}/image`,
  at: new Date(r.created_at).getTime(),
  ...(r.deleted_at ? { deleted: true } : {}),
});

/** Frame boleh dipakai untuk hasil baru: ada dan belum dihapus. `ref` sudah lolos validFrame (custom:<uuid>). */
export async function frameUsable(sql: postgres.Sql, ref: string): Promise<boolean> {
  const [row] = await sql`SELECT 1 FROM frames WHERE id = ${ref.slice('custom:'.length)} AND deleted_at IS NULL`;
  return !!row;
}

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

/** Grup frame: teks ≤ 30 karakter; kosong/null = tanpa grup. `undefined` = tidak valid. */
export function parseGroup(v: unknown): string | null | undefined {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string') return undefined;
  const g = v.trim().replace(/\s+/g, ' ');
  if (!g) return null;
  return g.length <= 30 ? g : undefined;
}

export function parseName(v: unknown): string | null {
  return typeof v === 'string' && v.trim() && v.trim().length <= 40 ? v.trim() : null;
}
