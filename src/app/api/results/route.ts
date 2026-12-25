import { NextResponse } from 'next/server';
import { currentUser, jsonError, unauthorized } from '@/lib/server/auth';
import { frameUsable } from '@/lib/server/frames';
import { decodeJpeg, MAX_PHOTOS, toSummary, validFilter, validFrame, type ResultRow } from '@/lib/server/results';
import { db, ensureSchema } from '@/lib/server/sql';

export const dynamic = 'force-dynamic';

/** Daftar hasil milik user yang login. */
export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();
    const rows = await db()<ResultRow[]>`
      SELECT id, is_public, created_at, updated_at FROM results
      WHERE user_id = ${user.id} ORDER BY created_at DESC LIMIT 200
    `;
    return NextResponse.json(rows.map(toSummary));
  } catch (err) {
    console.error('GET /api/results', err);
    return jsonError('Gagal memuat hasil.', 500);
  }
}

/** Simpan hasil baru: { photos: dataURL[], strip: dataURL, frame, filter }. */
export async function POST(req: Request) {
  const user = await currentUser().catch(() => null);
  if (!user) return unauthorized();

  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const { photos, strip, frame, filter } = body;
  if (!validFrame(frame)) return jsonError('Bingkai tidak valid.');
  if (!validFilter(filter)) return jsonError('Filter tidak valid.');
  if (!Array.isArray(photos) || photos.length < 1 || photos.length > MAX_PHOTOS) return jsonError('Jumlah foto tidak valid.');

  const images: [string, Buffer][] = [];
  const stripBuf = decodeJpeg(strip, 'Strip');
  if (typeof stripBuf === 'string') return jsonError(stripBuf);
  images.push(['strip', stripBuf]);
  for (let i = 0; i < photos.length; i++) {
    const buf = decodeJpeg(photos[i], `Foto ${i + 1}`);
    if (typeof buf === 'string') return jsonError(buf);
    images.push([`p${i}`, buf]);
  }

  try {
    await ensureSchema();
    if (!(await frameUsable(db(), frame))) return jsonError('Frame sudah tidak tersedia. Pilih frame lain.');
    const id = await db().begin(async tx => {
      const [row] = await tx<{ id: string }[]>`
        INSERT INTO results (user_id, frame, filter, photo_count)
        VALUES (${user.id}, ${frame}, ${filter}, ${photos.length})
        RETURNING id
      `;
      for (const [key, image] of images) {
        await tx`INSERT INTO result_images (result_id, key, image) VALUES (${row.id}, ${key}, ${image})`;
      }
      return row.id;
    });
    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    console.error('POST /api/results', err);
    return jsonError('Gagal menyimpan hasil.', 500);
  }
}
