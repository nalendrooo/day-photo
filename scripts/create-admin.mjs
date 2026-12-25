// Buat / perbarui akun superadmin.
// Pemakaian:  node --env-file=.env.local scripts/create-admin.mjs <username> <password>
// Password tidak disimpan di repo — hanya hash scrypt-nya yang masuk database.
import { randomBytes, scrypt as scryptCb } from 'node:crypto';
import { promisify } from 'node:util';
import postgres from 'postgres';

const scrypt = promisify(scryptCb);
const [rawUser, password] = process.argv.slice(2);
const username = rawUser?.trim().toLowerCase();

if (!username || !password) {
  console.error('Pemakaian: node --env-file=.env.local scripts/create-admin.mjs <username> <password>');
  process.exit(1);
}
if (!/^[a-z0-9_.]{3,20}$/.test(username)) {
  console.error('Username 3–20 karakter: huruf kecil, angka, titik, atau garis bawah.');
  process.exit(1);
}
if (password.length < 8) {
  console.error('Password minimal 8 karakter.');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL belum diset (jalankan dengan --env-file=.env.local).');
  process.exit(1);
}

// Format hash harus sama dengan src/lib/server/auth.ts
const salt = randomBytes(16);
const hash = `scrypt$${salt.toString('hex')}$${(await scrypt(password, salt, 64)).toString('hex')}`;

const sql = postgres(process.env.DATABASE_URL, { ssl: 'require', max: 1, onnotice: () => {} });
try {
  // Sinkron dengan tabel users di src/lib/server/sql.ts
  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      username      text NOT NULL UNIQUE,
      password_hash text NOT NULL,
      role          text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
      created_at    timestamptz NOT NULL DEFAULT now()
    )
  `;
  const [row] = await sql`
    INSERT INTO users (username, password_hash, role) VALUES (${username}, ${hash}, 'admin')
    ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash, role = 'admin'
    RETURNING id, username, role, (xmax = 0) AS created
  `;
  // Paksa login ulang di semua perangkat setelah password diganti.
  await sql`DELETE FROM auth_sessions WHERE user_id = ${row.id}`.catch(() => {});
  console.log(`${row.created ? 'Dibuat' : 'Diperbarui'}: @${row.username} (${row.role})`);
} finally {
  await sql.end();
}
