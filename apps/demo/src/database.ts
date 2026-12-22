import { IdbFs, PGlite } from '@electric-sql/pglite';
import type { Db } from '../../server/src/db/migrate.js';

const STORE_INTERVAL_MS = 2000;

/** The database of the demo. It runs in memory and is copied to IndexedDB. */
export async function openDatabase() {
  const fs = new IdbFs('damn');
  const write = fs.syncToFs.bind(fs);
  /** Whether a query has run since the last copy. */
  let dirty = false;
  // PGlite calls this after every query. A copy can take seconds, so it is made less often.
  fs.syncToFs = async () => void (dirty = true);
  const pglite = await PGlite.create({ fs });
  const db: Db = {
    query: async (sql, params) =>
      params ? pglite.query(sql, params) : ((await pglite.exec(sql)).at(-1) ?? { rows: [] }),
  };

  let last = Promise.resolve();
  let waiting = 0;
  /** Resolves once everything so far would survive closing the page. */
  const store = () => {
    // One at a time, and no query may change the files in the middle.
    waiting++;
    const next = last.then(() => {
      dirty = false;
      return pglite.runExclusive(() => write());
    });
    last = next.catch(() => void (dirty = true)).finally(() => waiting--);
    return next;
  };
  setInterval(() => {
    if (dirty && waiting === 0)
      store().catch((error: unknown) => console.error('Cannot store the game', error));
  }, STORE_INTERVAL_MS);
  return { db, store };
}
