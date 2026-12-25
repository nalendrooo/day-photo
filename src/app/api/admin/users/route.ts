import { NextResponse } from 'next/server';
import { jsonError, requireAdmin } from '@/lib/server/auth';
import { db, ensureSchema } from '@/lib/server/sql';
import type { AdminUser } from '@/lib/types';

export const dynamic = 'force-dynamic';

type Row = {
  username: string;
  role: 'user' | 'admin';
  created_at: Date;
  results: number;
  public_results: number;
  last_result: Date | null;
};

/** Admin: semua user terdaftar beserta ringkasan hasil fotonya. */
export async function GET() {
  const gate = await requireAdmin();
  if ('denied' in gate) return gate.denied;
  try {
    await ensureSchema();
    const rows = await db()<Row[]>`
      SELECT u.username, u.role, u.created_at,
             count(r.id)::int                           AS results,
             count(r.id) FILTER (WHERE r.is_public)::int AS public_results,
             max(r.created_at)                          AS last_result
      FROM users u LEFT JOIN results r ON r.user_id = u.id
      GROUP BY u.id
      ORDER BY u.created_at DESC
    `;
    const users: AdminUser[] = rows.map(r => ({
      username: r.username,
      role: r.role,
      createdAt: new Date(r.created_at).getTime(),
      results: r.results,
      publicResults: r.public_results,
      lastResultAt: r.last_result ? new Date(r.last_result).getTime() : null,
    }));
    return NextResponse.json(users);
  } catch (err) {
    console.error('GET /api/admin/users', err);
    return jsonError('Gagal memuat daftar user.', 500);
  }
}
