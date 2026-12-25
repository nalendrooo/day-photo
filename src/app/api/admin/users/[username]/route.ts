import { NextResponse } from 'next/server';
import { jsonError, requireAdmin, USERNAME_RE } from '@/lib/server/auth';
import { toSummary, type ResultRow } from '@/lib/server/results';
import { db, ensureSchema } from '@/lib/server/sql';
import type { AdminUser } from '@/lib/types';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ username: string }> };

/** Admin: detail satu user + semua hasil fotonya (termasuk yang privat). */
export async function GET(_req: Request, { params }: Ctx) {
  const gate = await requireAdmin();
  if ('denied' in gate) return gate.denied;

  const username = decodeURIComponent((await params).username).toLowerCase();
  if (!USERNAME_RE.test(username)) return jsonError('User tidak ditemukan.', 404);

  try {
    await ensureSchema();
    const sql = db();
    const [u] = await sql<{ id: string; username: string; role: 'user' | 'admin'; created_at: Date }[]>`
      SELECT id, username, role, created_at FROM users WHERE username = ${username}
    `;
    if (!u) return jsonError('User tidak ditemukan.', 404);

    const rows = await sql<ResultRow[]>`
      SELECT id, is_public, created_at, updated_at FROM results
      WHERE user_id = ${u.id} ORDER BY created_at DESC
    `;
    const results = rows.map(toSummary);
    const user: AdminUser = {
      username: u.username,
      role: u.role,
      createdAt: new Date(u.created_at).getTime(),
      results: results.length,
      publicResults: results.filter(r => r.isPublic).length,
      lastResultAt: results[0]?.at ?? null,
    };
    return NextResponse.json({ user, results });
  } catch (err) {
    console.error('GET /api/admin/users/[username]', err);
    return jsonError('Gagal memuat detail user.', 500);
  }
}
