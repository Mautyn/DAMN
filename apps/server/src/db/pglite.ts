import type { PGliteOptions } from '@electric-sql/pglite';
import type { Db } from './migrate.js';

export interface Database extends Db {
  close(): Promise<void>;
}

/**
 * PostgreSQL compiled to WebAssembly, for development, tests and the demo. It is not part of the
 * production image, so a production server without a configured database does not start.
 */
export async function openPglite(dir: string, options?: PGliteOptions): Promise<Database> {
  const { PGlite } = await import('@electric-sql/pglite');
  const pglite = await PGlite.create(dir, options);
  return {
    query: async (sql, params) =>
      params ? pglite.query(sql, params) : ((await pglite.exec(sql)).at(-1) ?? { rows: [] }),
    close: () => pglite.close(),
  };
}
