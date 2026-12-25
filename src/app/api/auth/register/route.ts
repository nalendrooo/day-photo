import { NextResponse } from 'next/server';
import { hashPassword, jsonError, startSession, validateCredentials, type User } from '@/lib/server/auth';
import { db, ensureSchema } from '@/lib/server/sql';

export async function POST(req: Request) {
  const creds = validateCredentials(await req.json().catch(() => null));
  if (typeof creds === 'string') return jsonError(creds);

  try {
    await ensureSchema();
    const hash = await hashPassword(creds.password);
    const [user] = await db()<User[]>`
      INSERT INTO users (username, password_hash) VALUES (${creds.username}, ${hash})
      ON CONFLICT (username) DO NOTHING
      RETURNING id, username, role
    `;
    if (!user) return jsonError('Username sudah dipakai.', 409);
    const res = NextResponse.json({ user }, { status: 201 });
    await startSession(res, user.id);
    return res;
  } catch (err) {
    console.error('POST /api/auth/register', err);
    return jsonError('Gagal mendaftar.', 500);
  }
}
