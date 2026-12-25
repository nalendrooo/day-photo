import { NextResponse } from 'next/server';
import { currentUser, jsonError, unauthorized } from '@/lib/server/auth';
import { validClipUrl } from '@/lib/server/results';
import { db, ensureSchema, UUID } from '@/lib/server/sql';

type Ctx = { params: Promise<{ id: string }> };

/** Pemilik mendaftarkan URL klip Live yang sudah diunggah ke Blob: { index, url }. */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!UUID.test(id)) return jsonError('Hasil tidak ditemukan.', 404);
  const user = await currentUser().catch(() => null);
  if (!user) return unauthorized();

  const { index, url } = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(index)) return jsonError('Nomor foto tidak valid.');
  if (!validClipUrl(url, id)) return jsonError('URL klip tidak valid.');

  try {
    await ensureSchema();
    const sql = db();
    const ok = await sql.begin(async tx => {
      const [row] = await tx<{ user_id: string; photo_count: number; clips: (string | null)[] | null }[]>`
        SELECT user_id, photo_count, clips FROM results WHERE id = ${id} FOR UPDATE
      `;
      if (!row || row.user_id !== user.id || (index as number) < 0 || (index as number) >= row.photo_count) return false;
      const clips = Array.from({ length: row.photo_count }, (_, i) => row.clips?.[i] ?? null);
      clips[index as number] = url;
      await tx`UPDATE results SET clips = ${tx.json(clips)} WHERE id = ${id}`;
      return true;
    });
    if (!ok) return jsonError('Hasil tidak ditemukan.', 404);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    console.error('POST /api/results/[id]/clips', err);
    return jsonError('Gagal menyimpan klip.', 500);
  }
}
