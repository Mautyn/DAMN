import pg from 'pg';
import { migrations, type Migration } from './migrations.js';

/** The part of a client that migrations need. A query without params may hold many statements. */
export interface Db {
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }>;
}

/**
 * Applies the migrations the database does not have yet and returns their names. Everything runs in
 * one transaction, so a failure changes nothing. Migrations unknown to this version are left alone,
 * which lets an older image run after a rollback.
 */
export async function migrate(db: Db, list: readonly Migration[] = migrations): Promise<string[]> {
  await db.query('BEGIN');
  try {
    // Two servers starting at once must not apply the same migration.
    await db.query("SELECT pg_advisory_xact_lock(hashtext('damn:migrate'))");
    await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const { rows } = await db.query('SELECT name FROM schema_migrations');
    const done = new Set((rows as { name: string }[]).map((row) => row.name));
    const pending = list.filter((m) => !done.has(m.name));
    for (const { name, sql } of pending) {
      await db.query(sql);
      await db.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
    }
    await db.query('COMMIT');
    return pending.map((m) => m.name);
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}

/**
 * Brings the database named by DATABASE_URL or the standard PG* variables up to date. Without
 * either, does nothing: the game does not need a database yet.
 */
export async function migrateOnStart(env: NodeJS.ProcessEnv = process.env): Promise<void> {
  if (!env.DATABASE_URL && !env.PGHOST) {
    console.log('No database configured, skipping migrations');
    return;
  }
  const client = new pg.Client({
    connectionString: env.DATABASE_URL,
    connectionTimeoutMillis: 10_000,
  });
  await client.connect();
  try {
    const applied = await migrate(client);
    console.log(`Migrations applied: ${applied.join(', ') || 'none'}`);
  } finally {
    await client.end();
  }
}
