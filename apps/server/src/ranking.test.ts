import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { RANKING_SIZE, type Ranking } from '@damn/shared';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { migrate } from './db/migrate.js';
import { openPglite } from './db/open.js';
import { createRanking } from './ranking.js';

const db = await openPglite('memory://');
/** The x-account header stands in for the session cookie. */
const ranking = createRanking(db, async (req) => {
  const accountId = Number(req.headers['x-account']);
  return accountId ? { id: 'session', accountId, role: 'player' } : null;
});
const server = createServer((req, res) => void ranking.handle(req.url ?? '', req, res));
let origin: string;
let ann: number;
let bob: number;

beforeAll(async () => {
  await migrate(db);
  const { rows } = await db.query(`
    INSERT INTO accounts (email, nickname, password_hash)
    VALUES ('a@example.com', 'Ann', 'x'), ('b@example.com', 'Bob', 'x') RETURNING id
  `);
  [ann, bob] = (rows as { id: number }[]).map(({ id }) => id) as [number, number];
  await new Promise<void>((r) => server.listen(0, r));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});
beforeEach(async () => {
  await db.query('DELETE FROM characters');
});
afterAll(async () => {
  server.close();
  await db.close();
});

async function read(account?: number) {
  const response = await fetch(`${origin}/api/ranking`, {
    headers: { 'x-account': String(account ?? '') },
  });
  return { status: response.status, ...((await response.json()) as Ranking) };
}

const add = (account: number, slot: number, name: string, points: number) =>
  db.query(
    `INSERT INTO characters (account_id, slot, class, name, points)
     VALUES ($1, $2, 'mage', $3, $4)`,
    [account, slot, name, points],
  );

test('characters of all accounts are listed by their points', async () => {
  await add(ann, 1, 'Ada', 10.5);
  await add(bob, 1, 'Bo', 30);
  await add(ann, 2, 'Cy', 10.5);
  await add(bob, 2, 'Di', 0);
  const { top, own } = await read(ann);
  expect(top.map(({ rank, name, points }) => [rank, name, points])).toEqual([
    [1, 'Bo', 30],
    [2, 'Ada', 10.5],
    [3, 'Cy', 10.5],
  ]);
  expect(own.map(({ rank, name }) => [rank, name])).toEqual([
    [2, 'Ada'],
    [3, 'Cy'],
  ]);
  expect(Object.keys(top[0] ?? {})).toEqual(['rank', 'id', 'name', 'class', 'level', 'points']);
});

test('a player below the listed places still learns the own position', async () => {
  await db.query(
    `INSERT INTO accounts (email, nickname, password_hash)
     SELECT i || '@others.com', 'other' || i, 'x' FROM generate_series(1, $1) AS i`,
    [RANKING_SIZE + 5],
  );
  await db.query(
    `INSERT INTO characters (account_id, slot, class, name, points)
     SELECT id, 1, 'archer', nickname, 100 FROM accounts WHERE email LIKE '%@others.com'`,
  );
  await add(ann, 1, 'Ada', 1);
  const { top, own } = await read(ann);
  expect(top).toHaveLength(RANKING_SIZE);
  expect(own).toMatchObject([{ rank: RANKING_SIZE + 6, name: 'Ada' }]);
});

test('needs a session', async () => {
  expect((await read()).status).toBe(401);
});
