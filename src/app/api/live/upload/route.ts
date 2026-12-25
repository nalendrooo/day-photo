import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { NextResponse } from 'next/server';
import { currentUser, jsonError } from '@/lib/server/auth';
import { db, ensureSchema, UUID } from '@/lib/server/sql';

const MAX_CLIP_BYTES = 8 * 1024 * 1024;

/**
 * Izin upload klip Live langsung dari browser ke Vercel Blob (tidak lewat server kita,
 * jadi batas body 4.5MB Vercel tidak berlaku). Token hanya diberikan ke pemilik hasil,
 * untuk path `live/<resultId>/<index>.(mp4|webm)`.
 */
export async function POST(req: Request) {
  let body: HandleUploadBody;
  try { body = (await req.json()) as HandleUploadBody; } catch { return jsonError('Body harus JSON.'); }

  try {
    const res = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const user = await currentUser();
        if (!user) throw new Error('Silakan masuk terlebih dahulu.');

        const { resultId, index } = JSON.parse(clientPayload ?? '{}') as { resultId?: string; index?: number };
        if (typeof resultId !== 'string' || !UUID.test(resultId) || !Number.isInteger(index)) throw new Error('Data klip tidak valid.');
        if (!new RegExp(`^live/${resultId}/${index}\\.(mp4|webm)$`).test(pathname)) throw new Error('Path klip tidak valid.');

        await ensureSchema();
        const [row] = await db()<{ user_id: string; photo_count: number }[]>`
          SELECT user_id, photo_count FROM results WHERE id = ${resultId}
        `;
        if (!row || row.user_id !== user.id) throw new Error('Hasil tidak ditemukan.');
        if (index! < 0 || index! >= row.photo_count) throw new Error('Nomor foto tidak valid.');

        return {
          allowedContentTypes: ['video/mp4', 'video/webm'],
          maximumSizeInBytes: MAX_CLIP_BYTES,
          addRandomSuffix: true, // URL tidak bisa ditebak
          cacheControlMaxAge: 60 * 60 * 24 * 365,
        };
      },
      // URL klip didaftarkan oleh browser lewat POST /api/results/<id>/clips,
      // karena callback dari Vercel tidak bisa menjangkau localhost saat development.
    });
    return NextResponse.json(res);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : 'Gagal menyiapkan upload.', 400);
  }
}
