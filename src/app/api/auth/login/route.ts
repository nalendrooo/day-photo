import { NextResponse } from 'next/server';
import { getDummyHash, jsonError, startSession, verifyPassword, type User } from '@/lib/server/auth';
import { db, ensureSchema } from '@/lib/server/sql';

export async function POST(req: Request) {
  const { username, password } = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
    return jsonError('Username dan password wajib diisi.');
  }

  try {
    await ensureSchema();
    const [row] = await db()<(User & { password_hash: string })[]>`
      SELECT id, username, role, password_hash FROM users WHERE username = ${username.trim().toLowerCase()}
    `;
    const ok = await verifyPassword(password.slice(0, 200), row?.password_hash ?? (await getDummyHash()));
    if (!row || !ok) return jsonError('Username atau password salah.', 401);

    const user: User = { id: row.id, username: row.username, role: row.role };
    const res = NextResponse.json({ user });
    await startSession(res, user.id);
    return res;
  } catch (err) {
    console.error('POST /api/auth/login', err);
    return jsonError('Gagal masuk.', 500);
  }
}
