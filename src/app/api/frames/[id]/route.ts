import { NextResponse } from 'next/server';
import { currentUser, forbidden, jsonError, unauthorized } from '@/lib/server/auth';
import { FRAME_COLUMNS, parseGroup, parseName, parseShots, toFrame, type FrameRow } from '@/lib/server/frames';
import { db, ensureSchema, UUID } from '@/lib/server/sql';

type Ctx = { params: Promise<{ id: string }> };
const notFound = () => jsonError('Frame tidak ditemukan.', 404);

async function requireAdmin() {
  const user = await currentUser().catch(() => null);
  if (!user) return unauthorized();
  if (user.role !== 'admin') return forbidden();
  return null;
}

/** Satu frame (juga yang sudah dihapus) — dipakai hasil lama untuk merender ulang strip/GIF. */
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!UUID.test(id)) return notFound();
  try {
    await ensureSchema();
    const sql = db();
    const [row] = await sql<FrameRow[]>`SELECT ${sql.unsafe(FRAME_COLUMNS)} FROM frames WHERE id = ${id}`;
    return row ? NextResponse.json(toFrame(row)) : notFound();
  } catch (err) {
    console.error('GET /api/frames/[id]', err);
    return jsonError('Gagal memuat frame.', 500);
  }
}

/** Admin: ubah nama / grup / pilihan jumlah foto, atau pulihkan frame yang dihapus (`deleted: false`). */
export async function PATCH(req: Request, { params }: Ctx) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await params;
  if (!UUID.test(id)) return notFound();

  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  try {
    await ensureSchema();
    const sql = db();
    const [cur] = await sql<FrameRow[]>`SELECT ${sql.unsafe(FRAME_COLUMNS)} FROM frames WHERE id = ${id}`;
    if (!cur) return notFound();

    let name = cur.name;
    if (body.name !== undefined) {
      const n = parseName(body.name);
      if (!n) return jsonError('Nama frame tidak valid.');
      name = n;
    }
    let group = cur.group_name;
    if (body.group !== undefined) {
      const g = parseGroup(body.group);
      if (g === undefined) return jsonError('Nama grup tidak valid (maks 30 karakter).');
      group = g;
    }
    let shots = toFrame(cur).shots;
    if (body.deleted !== undefined && body.deleted !== false) return jsonError('Untuk menghapus, gunakan DELETE.');
    if (body.shots !== undefined) {
      const s = parseShots(body.shots, cur.holes.length);
      if (typeof s === 'string') return jsonError(s);
      shots = s;
    }

    const [row] = await sql<FrameRow[]>`
      UPDATE frames SET name = ${name}, group_name = ${group}, shots = ${shots},
        deleted_at = ${body.deleted === false ? null : sql`deleted_at`}
      WHERE id = ${id}
      RETURNING ${sql.unsafe(FRAME_COLUMNS)}
    `;
    return NextResponse.json(toFrame(row));
  } catch (err) {
    console.error('PATCH /api/frames/[id]', err);
    return jsonError('Gagal menyimpan frame.', 500);
  }
}

/**
 * Admin: hapus frame (soft delete). Frame hilang dari pilihan user,
 * tapi hasil yang sudah memakainya tetap utuh dan masih bisa memuat gambar frame-nya.
 */
export async function DELETE(_req: Request, { params }: Ctx) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await params;
  if (!UUID.test(id)) return notFound();
  try {
    await ensureSchema();
    const res = await db()`UPDATE frames SET deleted_at = now() WHERE id = ${id} AND deleted_at IS NULL`;
    if (!res.count) return notFound();
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    console.error('DELETE /api/frames/[id]', err);
    return jsonError('Gagal menghapus frame.', 500);
  }
}
