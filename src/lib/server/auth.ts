import 'server-only';
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { db, ensureSchema } from './sql';

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const COOKIE = 'kb_session';
const SESSION_DAYS = 30;

export type User = { id: string; username: string; role: 'user' | 'admin' };

// ---- Validasi ----------------------------------------------------------

export const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export function validateCredentials(body: unknown): { username: string; password: string } | string {
  const { username, password } = (body ?? {}) as Record<string, unknown>;
  if (typeof username !== 'string' || typeof password !== 'string') return 'Username dan password wajib diisi.';
  const u = username.trim().toLowerCase();
  if (!USERNAME_RE.test(u)) return 'Username 3–20 karakter: huruf kecil, angka, titik, atau garis bawah.';
  if (password.length < PASSWORD_MIN) return `Password minimal ${PASSWORD_MIN} karakter.`;
  if (password.length > PASSWORD_MAX) return `Password maksimal ${PASSWORD_MAX} karakter.`;
  return { username: u, password };
}

// ---- Password (format: scrypt$<salt hex>$<hash hex>) — sama dengan scripts/create-admin.mjs

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export async function verifyPassword(pw: string, stored: string) {
  const [algo, saltHex, hashHex] = stored.split('$');
  if (algo !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scrypt(pw, Buffer.from(saltHex, 'hex'), expected.length);
  return timingSafeEqual(actual, expected);
}

// Hash tiruan agar login dengan username tak dikenal tetap memakan waktu yang sama.
let dummyHash: Promise<string> | undefined;
export const getDummyHash = () => (dummyHash ??= hashPassword('dummy-password-for-timing'));

// ---- Sesi --------------------------------------------------------------

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export async function startSession(res: NextResponse, userId: string) {
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  await ensureSchema();
  await db()`INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (${sha256(token)}, ${userId}, ${expires})`;
  res.cookies.set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires,
  });
}

export async function endSession(res: NextResponse) {
  const token = (await cookies()).get(COOKIE)?.value;
  if (token) await db()`DELETE FROM auth_sessions WHERE token_hash = ${sha256(token)}`;
  res.cookies.set(COOKIE, '', { path: '/', maxAge: 0 });
}

/** User yang sedang login, atau null. */
export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  await ensureSchema();
  const [row] = await db()<User[]>`
    SELECT u.id, u.username, u.role
    FROM auth_sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${sha256(token)} AND s.expires_at > now()
  `;
  return row ?? null;
}

// ---- Helper respons ----------------------------------------------------

export const jsonError = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
export const unauthorized = () => jsonError('Silakan masuk terlebih dahulu.', 401);
export const forbidden = () => jsonError('Hanya admin yang boleh melakukan ini.', 403);

/** User admin yang login, atau respons 401/403 yang siap dikembalikan. */
export async function requireAdmin(): Promise<{ user: User } | { denied: NextResponse }> {
  const user = await currentUser().catch(() => null);
  if (!user) return { denied: unauthorized() };
  if (user.role !== 'admin') return { denied: forbidden() };
  return { user };
}

/** Boleh melihat hasil: pemilik, admin, atau siapa saja bila publik. */
export const canView = (r: { is_public: boolean; user_id: string }, viewer: User | null) =>
  r.is_public || r.user_id === viewer?.id || viewer?.role === 'admin';
