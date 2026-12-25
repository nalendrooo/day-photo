import { del } from '@vercel/blob';
import { NextResponse } from 'next/server';
import { canView, currentUser, jsonError, unauthorized } from '@/lib/server/auth';
import { frameUsable } from '@/lib/server/frames';
import { clipUrls, decodeJpeg, toResult, validFilter, validFrame, type ResultRow } from '@/lib/server/results';
import { db, ensureSchema, UUID } from '@/lib/server/sql';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };
const notFound = () => jsonError('Hasil tidak ditemukan.', 404);

async function load(id: string) {
  await ensureSchema();
  const [row] = await db()<ResultRow[]>`
    SELECT r.*, u.username FROM results r JOIN users u ON u.id = r.user_id WHERE r.id = ${id}
  `;
  return row;
}

/** Detail hasil — untuk pemilik, atau siapa saja bila hasilnya publik. */
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!UUID.test(id)) return notFound();
  try {
    const [row, user] = await Promise.all([load(id), currentUser()]);
    // Hasil privat milik orang lain dianggap tidak ada (jangan bocorkan keberadaannya) — kecuali untuk admin.
    if (!row || !canView(row, user)) return notFound();
    return NextResponse.json(toResult(row, user?.id));
  } catch (err) {
    console.error('GET /api/results/[id]', err);
    return jsonError('Gagal memuat hasil.', 500);
  }
}

/** Ubah bingkai/filter/strip/status publik — hanya pemilik. */
export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!UUID.test(id)) return notFound();
  const user = await currentUser().catch(() => null);
  if (!user) return unauthorized();

  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const { frame, filter, strip, isPublic } = body;
  if (frame !== undefined && !validFrame(frame)) return jsonError('Bingkai tidak valid.');
  if (filter !== undefined && !validFilter(filter)) return jsonError('Filter tidak valid.');
  if (isPublic !== undefined && typeof isPublic !== 'boolean') return jsonError('Status publik tidak valid.');
  if ((frame !== undefined || filter !== undefined) && strip === undefined) return jsonError('Strip baru wajib dikirim.');
  let stripBuf: Buffer | undefined;
  if (strip !== undefined) {
    const b = decodeJpeg(strip, 'Strip');
    if (typeof b === 'string') return jsonError(b);
    stripBuf = b;
  }

  try {
    const row = await load(id);
    if (!row || row.user_id !== user.id) return notFound();
    // Frame lama (meski sudah dihapus) boleh tetap dipakai; ganti ke frame lain hanya ke yang masih aktif.
    if (frame !== undefined && frame !== row.frame && !(await frameUsable(db(), frame as string))) {
      return jsonError('Frame sudah tidak tersedia. Pilih frame lain.');
    }
    await db().begin(async tx => {
      await tx`
        UPDATE results SET
          frame      = ${(frame as string | undefined) ?? row.frame},
          filter     = ${(filter as string | undefined) ?? row.filter},
          is_public  = ${(isPublic as boolean | undefined) ?? row.is_public},
          updated_at = ${stripBuf ? tx`now()` : tx`updated_at`}
        WHERE id = ${id}
      `;
      if (stripBuf) await tx`UPDATE result_images SET image = ${stripBuf} WHERE result_id = ${id} AND key = 'strip'`;
    });
    return NextResponse.json(toResult((await load(id))!, user.id));
  } catch (err) {
    console.error('PATCH /api/results/[id]', err);
    return jsonError('Gagal menyimpan perubahan.', 500);
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!UUID.test(id)) return notFound();
  const user = await currentUser().catch(() => null);
  if (!user) return unauthorized();
  try {
    await ensureSchema();
    const rows = await db()<Pick<ResultRow, 'clips'>[]>`
      DELETE FROM results WHERE id = ${id} AND user_id = ${user.id} RETURNING clips
    `;
    if (!rows.length) return notFound();
    // Hapus juga video Live dari Blob (best-effort: kegagalan tidak membatalkan penghapusan hasil).
    const urls = clipUrls(rows[0]);
    if (urls.length) await del(urls).catch(err => console.error('Gagal menghapus klip Live dari Blob', err));
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    console.error('DELETE /api/results/[id]', err);
    return jsonError('Gagal menghapus hasil.', 500);
  }
}
