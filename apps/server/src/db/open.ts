import pg from 'pg';
import { migrate } from './migrate.js';
import { openPglite, type Database } from './pglite.js';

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
