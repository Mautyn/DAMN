import pg from 'pg';
import { migrate, type Db } from './migrate.js';

export interface Database extends Db {
  close(): Promise<void>;
}

/**
 * PostgreSQL compiled to WebAssembly, for development and tests. It is not part of the production
 * image, so a production server without a configured database does not start.
 */
export async function openPglite(dir: string): Promise<Database> {
  const { PGlite } = await import('@electric-sql/pglite');
  const pglite = await PGlite.create(dir);
  return {
    query: async (sql, params) =>
      params ? pglite.query(sql, params) : ((await pglite.exec(sql)).at(-1) ?? { rows: [] }),
    close: () => pglite.close(),
  };
}

/**
 * Opens the database named by DATABASE_URL or the standard PG* variables, or else a local one in
 * the directory PGLITE_DIR, and brings its schema up to date.
 */
export async function openDatabase(env: NodeJS.ProcessEnv = process.env): Promise<Database> {
  if (!env.DATABASE_URL && !env.PGHOST) {
    const dir = env.PGLITE_DIR ?? '.pglite';
    console.log(`No database configured, using a local one: ${dir}`);
    const db = await openPglite(dir);
    await migrate(db);
    return db;
  }
  const pool = new pg.Pool({
    connectionString: env.DATABASE_URL,
    connectionTimeoutMillis: 10_000,
  });
  // The pool replaces a broken idle connection by itself, but an unhandled event would be fatal.
  pool.on('error', (error) => console.error('Database connection lost', error));
  // Migrations are a transaction, so they need one connection to themselves.
  const client = await pool.connect();
  try {
    console.log(`Migrations applied: ${(await migrate(client)).join(', ') || 'none'}`);
  } finally {
    client.release();
  }
  return { query: (sql, params) => pool.query(sql, params), close: () => pool.end() };
}
