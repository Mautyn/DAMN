import { PGlite } from '@electric-sql/pglite';
import type { Session } from '../../server/src/accounts.js';
import { migrate, type Db } from '../../server/src/db/migrate.js';
import { migrations } from '../../server/src/db/migrations.js';

/** The contents of a database, without its schema. */
export interface Save {
  /** The names of the migrations that make the schema these rows fit. */
  migrations: string[];
  /** The rows of each table as a JSON array. */
  tables: { name: string; rows: string }[];
}

/**
 * The history of items only grows, and nobody looks for duplicates in a demo. Saving it every time
 * would make long games stutter.
 */
const UNSAVED = 'item_log';

/**
 * The database of the demo. It lives in memory. Only its rows are saved, because the files of
 * PostgreSQL take 40 MB and every change rewrites 16 MB of them.
 */
export async function openDatabase(save?: Save) {
  const pglite = await PGlite.create('memory://');
  const db: Db = {
    query: async (sql, params) =>
      params ? pglite.query(sql, params) : ((await pglite.exec(sql)).at(-1) ?? { rows: [] }),
  };
  if (save) await restore(db, save);
  await migrate(db);

  const tables = (await tableNames(db)).filter((name) => name !== UNSAVED);
  const rowsOf = tables.map(
    (name) => `SELECT '${name}' AS name, coalesce(json_agg(t), '[]')::text AS rows FROM ${name} t`,
  );
  return {
    db,
    /** Everything in the database, or null in the middle of a transaction. */
    async dump(): Promise<Save | null> {
      if (pglite.isInTransaction()) return null;
      const { rows } = await db.query(rowsOf.join(' UNION ALL '));
      return { migrations: migrations.map(({ name }) => name), tables: rows as Save['tables'] };
    },
  };
}

/** The only account of a demo, created on the first visit, and the session of whoever plays. */
export async function openDemoAccount(db: Db): Promise<Session> {
  await db.query(
    `INSERT INTO accounts (email, nickname, password_hash)
     SELECT 'demo@example.com', 'Demo', '' WHERE NOT EXISTS (SELECT 1 FROM accounts)`,
  );
  const { rows } = await db.query('SELECT id FROM accounts');
  return { id: 'demo', accountId: (rows as [{ id: number }])[0].id, role: 'player' };
}

async function tableNames(db: Db) {
  const { rows } = await db.query(
    `SELECT quote_ident(tablename) AS name FROM pg_tables
     WHERE schemaname = 'public' AND tablename <> 'schema_migrations'`,
  );
  return (rows as { name: string }[]).map(({ name }) => name);
}

/** Fills an empty database. Later migrations then change the rows like those of a real server. */
async function restore(db: Db, save: Save) {
  await migrate(
    db,
    migrations.filter(({ name }) => save.migrations.includes(name)),
  );
  // Without the checks of foreign keys, so the order of the tables does not matter.
  await db.query('SET session_replication_role = replica');
  for (const { name, rows } of save.tables) {
    // Older saves have it.
    if (name === UNSAVED) continue;
    await db.query(
      `INSERT INTO ${name} OVERRIDING SYSTEM VALUE
       SELECT * FROM json_populate_recordset(NULL::${name}, $1)`,
      [rows],
    );
  }
  await db.query('SET session_replication_role = DEFAULT');

  const { rows } = await db.query(
    `SELECT quote_ident(table_name) AS table, quote_ident(column_name) AS column
     FROM information_schema.columns WHERE table_schema = 'public' AND is_identity = 'YES'`,
  );
  // New rows must not get the IDs of the restored ones.
  for (const { table, column } of rows as { table: string; column: string }[])
    await db.query(
      `SELECT setval(pg_get_serial_sequence('${table}', '${column}'), max(${column}))
       FROM ${table}`,
    );
}
