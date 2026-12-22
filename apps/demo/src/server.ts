import type { Server } from 'node:http';
import type { Location } from '@damn/shared';
import type { Session } from '../../server/src/accounts.js';
import { createCharacters } from '../../server/src/characters.js';
import { migrate } from '../../server/src/db/migrate.js';
import { openPglite } from '../../server/src/db/pglite.js';
import { createGame } from '../../server/src/game.js';
import { createProgressStore } from '../../server/src/progress.js';
import { callApi } from './api.js';
import type { LocalServer } from './ws.js';

/** A closed page cannot wait for the last save, so saves are frequent. */
const SAVE_INTERVAL_MS = 5000;

/** Starts the game server in this page. Whoever connects is logged in to its only account. */
export async function startServer(start: Location) {
  // Writing to IndexedDB can take seconds, so nothing waits for it.
  const db = await openPglite('idb://damn', { relaxedDurability: true });
  await migrate(db);
  await db.query(
    `INSERT INTO accounts (email, nickname, password_hash)
     SELECT 'demo@example.com', 'Demo', '' WHERE NOT EXISTS (SELECT 1 FROM accounts)`,
  );
  const { rows } = await db.query('SELECT id FROM accounts');
  const session: Session = { id: 'demo', accountId: (rows as [{ id: number }])[0].id };
  const authenticate = async () => session;

  const server: LocalServer = {};
  const characters = createCharacters(db, authenticate, (id) => game.drop(id));
  const game = createGame(
    server as unknown as Server,
    authenticate,
    createProgressStore(db),
    SAVE_INTERVAL_MS,
    start,
  );
  return {
    server,
    fetch: (path: string, init?: RequestInit) => callApi(characters.handle, path, init),
  };
}
