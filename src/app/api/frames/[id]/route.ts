import { NextResponse } from 'next/server';
import { currentUser, forbidden, jsonError, unauthorized } from '@/lib/server/auth';
import { FRAME_COLUMNS, parseName, parseShots, toFrame, type FrameRow } from '@/lib/server/frames';
import { db, ensureSchema, UUID } from '@/lib/server/sql';

type Ctx = { params: Promise<{ id: string }> };
const notFound = () => jsonError('Frame tidak ditemukan.', 404);

async function requireAdmin() {
  const user = await currentUser().catch(() => null);
  if (!user) return unauthorized();
  if (user.role !== 'admin') return forbidden();
  return null;
}

/** Admin: ubah nama / pilihan jumlah foto. */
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
    let shots = toFrame(cur).shots;
    if (body.shots !== undefined) {
      const s = parseShots(body.shots, cur.holes.length);
      if (typeof s === 'string') return jsonError(s);
      shots = s;
    }

    const [row] = await sql<FrameRow[]>`
      UPDATE frames SET name = ${name}, shots = ${shots} WHERE id = ${id}
      RETURNING ${sql.unsafe(FRAME_COLUMNS)}
    `;
    return NextResponse.json(toFrame(row));
  } catch (err) {
    console.error('PATCH /api/frames/[id]', err);
    return jsonError('Gagal menyimpan frame.', 500);
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await params;
  if (!UUID.test(id)) return notFound();
  try {
    await ensureSchema();
    const res = await db()`DELETE FROM frames WHERE id = ${id}`;
    if (!res.count) return notFound();
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    console.error('DELETE /api/frames/[id]', err);
    return jsonError('Gagal menghapus frame.', 500);
  }
}
