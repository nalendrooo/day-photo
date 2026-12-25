import 'server-only';
import postgres from 'postgres';

type Sql = postgres.Sql;
const g = globalThis as unknown as { __sql?: Sql; __schema?: Promise<unknown>; __schemaKey?: string };

/** Satu koneksi bersama per instance (aman untuk hot-reload & serverless). */
export function db(): Sql {
  if (g.__sql) return g.__sql;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL belum diset.');
  g.__sql = postgres(url, { ssl: 'require', max: 3, idle_timeout: 20, onnotice: () => {} });
  return g.__sql;
}

/** DDL dijalankan berurutan; idempotent. Jaga tetap sinkron dengan scripts/create-admin.mjs. */
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    username      text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    role          text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    created_at    timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash text PRIMARY KEY,
    user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS frames (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name       text NOT NULL,
    width      integer NOT NULL,
    height     integer NOT NULL,
    holes      jsonb NOT NULL,
    image      bytea NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  // Pilihan jumlah foto per frame (mis. {3,6}); NULL = default (isi semua lubang).
  `ALTER TABLE frames ADD COLUMN IF NOT EXISTS shots integer[]`,
  // Soft delete: frame disembunyikan dari pilihan, tapi hasil lama tetap bisa memuat gambarnya.
  `ALTER TABLE frames ADD COLUMN IF NOT EXISTS deleted_at timestamptz`,
  // Grup frame (mis. "Ulang tahun"), untuk mengelompokkan pilihan frame. NULL = "Lainnya".
  `ALTER TABLE frames ADD COLUMN IF NOT EXISTS group_name text`,
  `CREATE TABLE IF NOT EXISTS results (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    frame       text NOT NULL,
    filter      text NOT NULL,
    photo_count integer NOT NULL,
    is_public   boolean NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS results_user_idx ON results (user_id, created_at DESC)`,
  // URL klip Live (Vercel Blob) per foto, mis. ["https://…", null, …]; NULL = tanpa Live.
  `ALTER TABLE results ADD COLUMN IF NOT EXISTS clips jsonb`,
  `CREATE TABLE IF NOT EXISTS result_images (
    result_id uuid NOT NULL REFERENCES results(id) ON DELETE CASCADE,
    key       text NOT NULL,
    image     bytea NOT NULL,
    PRIMARY KEY (result_id, key)
  )`,
];

const SCHEMA_KEY = SCHEMA.join(';');

/**
 * Buat tabel bila belum ada — sekali per instance per versi skema.
 * Kunci = isi SCHEMA, agar hot-reload di dev tetap menjalankan DDL baru.
 */
export function ensureSchema() {
  if (g.__schemaKey !== SCHEMA_KEY) {
    g.__schemaKey = SCHEMA_KEY;
    g.__schema = (async () => {
      const sql = db();
      for (const stmt of SCHEMA) await sql.unsafe(stmt);
    })().catch(err => { g.__schemaKey = undefined; throw err; });
  }
  return g.__schema!;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
