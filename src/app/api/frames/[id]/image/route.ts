import { db, ensureSchema, UUID } from '@/lib/server/sql';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response('Not found', { status: 404 });
  try {
    await ensureSchema();
    const [row] = await db()<{ image: Buffer }[]>`SELECT image FROM frames WHERE id = ${id}`;
    if (!row) return new Response('Not found', { status: 404 });
    return new Response(new Uint8Array(row.image), {
      headers: {
        'Content-Type': 'image/png',
        // Gambar frame tidak pernah berubah untuk id yang sama.
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (err) {
    console.error('GET /api/frames/[id]/image', err);
    return new Response('Error', { status: 500 });
  }
}
