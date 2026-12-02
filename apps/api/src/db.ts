/**
 * Доступ к PostgreSQL: минимальный интерфейс query(), общий для pg (прод)
 * и PGlite (тесты, настоящий Postgres в WASM). Схема — в migrate().
 */
export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  close(): Promise<void>;
}

export async function createPgDb(url: string): Promise<Db> {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  return {
    query: async (sql, params) => {
      const r = await pool.query(sql, params as unknown[]);
      return { rows: r.rows };
    },
    close: () => pool.end(),
  };
}

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  email text UNIQUE,
  pass_hash text,
  tg_id text UNIQUE,
  max_id text UNIQUE,
  name text,
  plan text NOT NULL DEFAULT 'free',
  plan_until timestamptz,
  plan_lifetime boolean NOT NULL DEFAULT false,
  trial_used boolean NOT NULL DEFAULT false,
  first_source text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS payments (
  order_id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  provider text NOT NULL,
  plan text NOT NULL,
  period text NOT NULL,
  amount_rub integer NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  provider_payment_id text,
  payment_url text,
  demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);
CREATE INDEX IF NOT EXISTS payments_user ON payments(user_id);
CREATE SEQUENCE IF NOT EXISTS docs_seq;
CREATE TABLE IF NOT EXISTS docs (
  user_id uuid NOT NULL REFERENCES users(id),
  entity text NOT NULL,
  id text NOT NULL,
  data jsonb,
  deleted boolean NOT NULL DEFAULT false,
  updated_at bigint NOT NULL,
  server_ts bigint NOT NULL,
  PRIMARY KEY (user_id, entity, id)
);
CREATE INDEX IF NOT EXISTS docs_changes ON docs(user_id, server_ts);
CREATE TABLE IF NOT EXISTS auth_codes (
  code text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  kind text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS applied_commands (
  id text PRIMARY KEY,
  user_id uuid NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);
`;

export async function migrate(db: Db): Promise<void> {
  for (const stmt of SCHEMA.split(';').map((s) => s.trim()).filter(Boolean)) {
    await db.query(stmt);
  }
}
