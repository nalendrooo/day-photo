import { NextResponse } from 'next/server';
import { currentUser, forbidden, jsonError as bad, unauthorized } from '@/lib/server/auth';
import { FRAME_COLUMNS, FRAME_COLUMNS_F, parseGroup, parseName, parseShots, toFrame, type FrameRow } from '@/lib/server/frames';
import { db, ensureSchema } from '@/lib/server/sql';
import { defaultShots, type Rect } from '@/lib/types';

export const dynamic = 'force-dynamic';

const PNG_PREFIX = 'data:image/png;base64,';
const MAX_BYTES = 3.5 * 1024 * 1024; // batas body Vercel 4.5MB, sisakan ruang base64
const MAX_SIDE = 4000;

/**
 * Publik: frame yang masih aktif.
 * Admin dengan `?all=1`: termasuk yang sudah dihapus, plus jumlah hasil & user yang memakainya.
 */
export async function GET(req: Request) {
  try {
    await ensureSchema();
    const sql = db();
    if (new URL(req.url).searchParams.get('all') === '1') {
      const user = await currentUser();
      if (!user) return unauthorized();
      if (user.role !== 'admin') return forbidden();
      const rows = await sql<(FrameRow & { uses: number; users: number })[]>`
        SELECT ${sql.unsafe(FRAME_COLUMNS_F)}, count(r.id)::int AS uses, count(DISTINCT r.user_id)::int AS users
        FROM frames f LEFT JOIN results r ON r.frame = 'custom:' || f.id::text
        GROUP BY f.id
        ORDER BY f.deleted_at IS NOT NULL, f.created_at DESC
      `;
      return NextResponse.json(rows.map(r => ({ ...toFrame(r), uses: r.uses, users: r.users })));
    }
    const rows = await sql<FrameRow[]>`
      SELECT ${sql.unsafe(FRAME_COLUMNS)} FROM frames WHERE deleted_at IS NULL ORDER BY created_at DESC
    `;
    return NextResponse.json(rows.map(toFrame));
  } catch (err) {
    console.error('GET /api/frames', err);
    return bad('Gagal memuat frame.', 500);
  }
}

const isInt = (n: unknown, min: number, max: number): n is number =>
  Number.isInteger(n) && (n as number) >= min && (n as number) <= max;

/** Admin: unggah frame { name, group?, width, height, holes, src, shots? }. */
export async function POST(req: Request) {
  const user = await currentUser().catch(() => null);
  if (!user) return unauthorized();
  if (user.role !== 'admin') return forbidden();

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return bad('Body harus JSON.'); }

  const { width, height, holes, src } = body;
  const name = parseName(body.name);
  if (!name) return bad('Nama frame tidak valid.');
  const group = parseGroup(body.group);
  if (group === undefined) return bad('Nama grup tidak valid (maks 30 karakter).');
  if (!isInt(width, 1, MAX_SIDE) || !isInt(height, 1, MAX_SIDE)) return bad('Ukuran frame tidak valid.');
  if (!Array.isArray(holes) || holes.length < 1 || holes.length > 20) return bad('Area foto tidak valid.');
  const rects: Rect[] = [];
  for (const h of holes as Record<string, unknown>[]) {
    if (!h || !isInt(h.x, 0, width) || !isInt(h.y, 0, height) || !isInt(h.w, 1, width) || !isInt(h.h, 1, height)) {
      return bad('Area foto tidak valid.');
    }
    rects.push({ x: h.x, y: h.y, w: h.w, h: h.h });
  }
  const shots = body.shots === undefined ? defaultShots(rects.length) : parseShots(body.shots, rects.length);
  if (typeof shots === 'string') return bad(shots);
  if (typeof src !== 'string' || !src.startsWith(PNG_PREFIX)) return bad('Frame harus PNG.');
  const image = Buffer.from(src.slice(PNG_PREFIX.length), 'base64');
  if (image.length > MAX_BYTES) return bad('Frame terlalu besar (maks 3.5MB).', 413);
  if (image.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return bad('File bukan PNG yang valid.');

  try {
    await ensureSchema();
    const sql = db();
    const [row] = await sql<FrameRow[]>`
      INSERT INTO frames (name, group_name, width, height, holes, shots, image)
      VALUES (${name}, ${group}, ${width}, ${height}, ${sql.json(rects)}, ${shots}, ${image})
      RETURNING ${sql.unsafe(FRAME_COLUMNS)}
    `;
    return NextResponse.json(toFrame(row), { status: 201 });
  } catch (err) {
    console.error('POST /api/frames', err);
    return bad('Gagal menyimpan frame.', 500);
  }
}
