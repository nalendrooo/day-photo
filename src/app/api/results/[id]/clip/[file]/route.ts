import { get } from '@vercel/blob';
import { canView, currentUser } from '@/lib/server/auth';
import { db, ensureSchema, UUID } from '@/lib/server/sql';

type Ctx = { params: Promise<{ id: string; file: string }> };
const notFound = () => new Response('Not found', { status: 404 });

/**
 * Proxy video Live dari Blob privat: `/api/results/<id>/clip/<index>.(mp4|webm)`.
 * Hak akses sama dengan hasilnya (pemilik, admin, atau publik). Header Range diteruskan
 * agar video bisa diputar & digeser di browser.
 */
export async function GET(req: Request, { params }: Ctx) {
  const { id, file } = await params;
  const m = /^(\d)\.(mp4|webm)$/.exec(file);
  if (!UUID.test(id) || !m) return notFound();
  const index = Number(m[1]);

  try {
    await ensureSchema();
    const [row] = await db()<{ is_public: boolean; user_id: string; clips: (string | null)[] | null }[]>`
      SELECT is_public, user_id, clips FROM results WHERE id = ${id}
    `;
    const url = row?.clips?.[index];
    if (!row || !url) return notFound();
    if (!row.is_public && !canView(row, await currentUser())) return notFound();

    const range = req.headers.get('range');
    const blob = await get(url, { access: 'private', ...(range && { headers: { Range: range } }) });
    if (!blob || blob.statusCode !== 200) return notFound();

    const h = blob.headers;
    const headers = new Headers({
      'Content-Type': blob.blob.contentType,
      'Accept-Ranges': 'bytes',
      // URL proxy memuat ?v=<id acak klip> → aman di-cache lama; "private" agar tidak di-cache CDN bersama.
      'Cache-Control': 'private, max-age=31536000, immutable',
    });
    for (const k of ['content-length', 'content-range']) {
      const v = h.get(k);
      if (v) headers.set(k, v);
    }
    return new Response(blob.stream, { status: h.get('content-range') ? 206 : 200, headers });
  } catch (err) {
    console.error('GET /api/results/[id]/clip/[file]', err);
    return new Response('Error', { status: 500 });
  }
}
