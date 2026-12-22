import type { Server } from 'node:http';
import { Location } from '@damn/shared';
import type { Session } from '../../server/src/accounts.js';
import { createCharacters } from '../../server/src/characters.js';
import { createGame } from '../../server/src/game.js';
import { createItemStore } from '../../server/src/items.js';
import { createProgressStore } from '../../server/src/progress.js';
import { createRanking } from '../../server/src/ranking.js';
import { callApi } from './api.js';
import { openDatabase, type Save } from './database.js';
import { openStorage } from './storage.js';
import type { LocalServer } from './ws.js';

/** A closed page cannot wait for the last save, so saves are frequent. */
const SAVE_INTERVAL_MS = 2000;

/** Starts the game server in this page. Whoever connects is logged in to its only account. */
export async function startServer() {
  const storage = await openStorage<Save>();
  const { db, dump } = await openDatabase(await storage.read());
  const store = async () => {
    const save = await dump();
    if (save) await storage.write(save);
  };
  await db.query(
    `INSERT INTO accounts (email, nickname, password_hash)
     SELECT 'demo@example.com', 'Demo', '' WHERE NOT EXISTS (SELECT 1 FROM accounts)`,
  );
  const { rows } = await db.query('SELECT id FROM accounts');
  const session: Session = {
    id: 'demo',
    accountId: (rows as [{ id: number }])[0].id,
    role: 'player',
  };
  const authenticate = async () => session;

  const server: LocalServer = {};
  const characters = createCharacters(db, authenticate, (id) => game.drop(id));
  const ranking = createRanking(db, authenticate);
  const game = createGame(
    server as unknown as Server,
    authenticate,
    createProgressStore(db),
    createItemStore(db),
    SAVE_INTERVAL_MS,
    Location.town,
  );
  setInterval(() => {
    store().catch((error: unknown) => console.error('Cannot save the game', error));
  }, SAVE_INTERVAL_MS);
  return {
    server,
    async fetch(path: string, init?: RequestInit) {
      const { handle } = path === '/api/ranking' ? ranking : characters;
      const response = await callApi(handle, path, init);
      // A new character must not disappear when the player refreshes the page right away.
      if (init?.method === 'POST') await store();
      return response;
    },
  };
}
