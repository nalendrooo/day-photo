import 'server-only';
import { db, ensureSchema, UUID } from './sql';

export type SharedResult = { username: string; photoCount: number; createdAt: Date; strip?: Buffer };

/**
 * Data hasil untuk pratinjau link (WhatsApp, Telegram, dll).
 * Hanya hasil PUBLIK — crawler tidak membawa cookie, dan hasil privat tidak boleh bocor lewat pratinjau.
 */
export async function loadShared(id: string, withStrip = false): Promise<SharedResult | null> {
  if (!UUID.test(id)) return null;
  await ensureSchema();
  const [row] = await db()<{ username: string; photo_count: number; created_at: Date; image: Buffer | null }[]>`
    SELECT u.username, r.photo_count, r.created_at,
           ${withStrip ? db()`(SELECT image FROM result_images WHERE result_id = r.id AND key = 'strip')` : db()`NULL`} AS image
    FROM results r JOIN users u ON u.id = r.user_id
    WHERE r.id = ${id} AND r.is_public
  `;
  if (!row) return null;
  return { username: row.username, photoCount: row.photo_count, createdAt: row.created_at, strip: row.image ?? undefined };
}
