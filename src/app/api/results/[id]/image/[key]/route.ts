import { canView, currentUser } from '@/lib/server/auth';
import { IMAGE_KEY } from '@/lib/server/results';
import { db, ensureSchema, UUID } from '@/lib/server/sql';

type Ctx = { params: Promise<{ id: string; key: string }> };

/** Gambar strip (`strip`) atau foto satuan (`p0`, `p1`, …) — untuk pemilik, atau publik. */
export async function GET(_req: Request, { params }: Ctx) {
  const { id, key } = await params;
  if (!UUID.test(id) || !IMAGE_KEY.test(key)) return new Response('Not found', { status: 404 });
  try {
    await ensureSchema();
    const [row] = await db()<{ image: Buffer; is_public: boolean; user_id: string }[]>`
      SELECT i.image, r.is_public, r.user_id
      FROM result_images i JOIN results r ON r.id = i.result_id
      WHERE i.result_id = ${id} AND i.key = ${key}
    `;
    if (!row) return new Response('Not found', { status: 404 });
    if (!row.is_public) {
      const user = await currentUser();
      if (!canView(row, user)) return new Response('Not found', { status: 404 });
    }
    return new Response(new Uint8Array(row.image), {
      headers: {
        'Content-Type': 'image/jpeg',
        // URL strip memuat ?v=<updated_at>, foto satuan tidak pernah berubah.
        'Cache-Control': 'private, max-age=31536000, immutable',
      },
    });
  } catch (err) {
    console.error('GET /api/results/[id]/image/[key]', err);
    return new Response('Error', { status: 500 });
  }
}
