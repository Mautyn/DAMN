import type { Server } from 'node:http';
import type { Location } from '@damn/shared';
import type { Session } from '../../server/src/accounts.js';
import { createCharacters } from '../../server/src/characters.js';
import { migrate } from '../../server/src/db/migrate.js';
import { createGame } from '../../server/src/game.js';
import { createItemStore } from '../../server/src/items.js';
import { createProgressStore } from '../../server/src/progress.js';
import { callApi } from './api.js';
import { openDatabase } from './database.js';
import type { LocalServer } from './ws.js';

/** A closed page cannot wait for the last save, so saves are frequent. */
const SAVE_INTERVAL_MS = 5000;

/** Starts the game server in this page. Whoever connects is logged in to its only account. */
export async function startServer(start: Location) {
  const { db, store } = await openDatabase();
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
    createItemStore(db),
    SAVE_INTERVAL_MS,
    start,
  );
  return {
    server,
    async fetch(path: string, init?: RequestInit) {
      const response = await callApi(characters.handle, path, init);
      // A new character must not disappear when the player refreshes the page right away.
      if (init?.method === 'POST') await store();
      return response;
    },
  };
}
