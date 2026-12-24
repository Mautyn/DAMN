import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Character } from '@damn/shared';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { createCharacters } from './characters.js';
import { migrate } from './db/migrate.js';
import { openPglite } from './db/open.js';

const db = await openPglite('memory://');
let characters: ReturnType<typeof createCharacters>;
let deleted: number[];
/** The x-account header stands in for the session cookie. */
const server = createServer((req, res) => void characters.handle(req.url ?? '', req, res));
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
  deleted = [];
  characters = createCharacters(
    db,
    async (req) => {
      const accountId = Number(req.headers['x-account']);
      return accountId ? { id: 'session', accountId, role: 'player' } : null;
    },
    (id) => deleted.push(id),
  );
  await db.query('DELETE FROM characters');
  await db.query('DELETE FROM items');
  await db.query('UPDATE accounts SET newcomer = true');
});
afterAll(async () => {
  server.close();
  await db.close();
});

async function call(path: string, account?: number, body?: unknown) {
  const response = await fetch(`${origin}/api/characters${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', 'x-account': String(account ?? '') },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    ...(text ? (JSON.parse(text) as { error?: string; id?: number }) : {}),
  };
}
const list = async (account: number) => {
  const response = await call('', account);
  return (response as unknown as { characters: Character[] }).characters;
};
const create = (slot: unknown, account = ann, name: unknown = 'Borys') =>
  call('', account, { slot, class: 'archer', name });

test('a new character appears in its slot', async () => {
  expect(await list(ann)).toEqual([]);
  const { status, id } = await create(2, ann, '  Borys ');
  expect(status).toBe(201);
  expect(await list(ann)).toEqual([
    {
      id,
      slot: 2,
      class: 'archer',
      name: 'Borys',
      level: 1,
      xp: 0,
      points: 0,
      luck: 100,
      deaths: 0,
      bosses: [],
      lastPlace: null,
      newcomer: true,
      equipped: [
        { position: 0, item: 'bow-0' },
        { position: 1, item: 'quiver-0' },
      ],
    },
  ]);
  expect(await list(bob)).toEqual([]);
});

test('the list tells what a character has been through, and only what it wears', async () => {
  const { id } = await create(1);
  await create(2);
  await db.query(
    `UPDATE characters SET xp = 5, luck = 80, deaths = 2, bosses = '{36}', last_place = 'Mire'
     WHERE id = $1`,
    [id],
  );
  await db.query(
    `INSERT INTO items (definition, account_id, character_id, place, slot)
     VALUES ('ring-3', $1, $2, 'equipped', 3), ('ring-4', $1, $2, 'backpack', 0),
       ('ring-5', $1, NULL, 'storage', 0)`,
    [ann, id],
  );
  const [first, second] = await list(ann);
  expect(first).toMatchObject({ xp: 5, luck: 80, deaths: 2, bosses: [36], lastPlace: 'Mire' });
  expect(first?.equipped.map(({ item }) => item)).toEqual(['bow-0', 'quiver-0', 'ring-3']);
  expect(second?.equipped).toHaveLength(2);
});

test('a new character has the weapon and the item of its class', async () => {
  const { id } = await create(1);
  // The slot is taken, so this one must not leave any items behind.
  await create(1);
  const { rows } = await db.query(
    'SELECT character_id, definition, place, slot FROM items ORDER BY slot',
  );
  expect(rows).toEqual([
    { character_id: id, definition: 'bow-0', place: 'equipped', slot: 0 },
    { character_id: id, definition: 'quiver-0', place: 'equipped', slot: 1 },
  ]);
});

test('only the first character an account ever has is a newcomer', async () => {
  const { id } = await create(2);
  await create(1);
  // Bob has not had one yet.
  await create(1, bob);
  expect((await list(ann)).map(({ slot, newcomer }) => [slot, newcomer])).toEqual([
    [1, false],
    [2, true],
  ]);
  expect((await list(bob)).map(({ newcomer }) => newcomer)).toEqual([true]);

  await call('/delete', ann, { id, name: 'Borys' });
  await create(2);
  expect((await list(ann)).map(({ newcomer }) => newcomer)).toEqual([false, false]);
});

test('there is no fourth character', async () => {
  for (const slot of [1, 2, 3]) expect((await create(slot)).status).toBe(201);
  for (const slot of [1, 2, 3])
    expect(await create(slot)).toMatchObject({ status: 409, error: 'This slot is already taken.' });
  for (const slot of [0, 4, 1.5, '1', null, undefined])
    expect((await create(slot)).status).toBe(400);
  expect(await list(ann)).toHaveLength(3);
  expect((await create(1, bob)).status).toBe(201);
});

test('two requests at once fill a slot once', async () => {
  const results = await Promise.all([create(1), create(1)]);
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
});

test.each([
  ['an unknown class', { slot: 1, class: 'necromancer', name: 'Borys' }],
  ['a short name', { slot: 1, class: 'mage', name: 'ab' }],
  ['a name with markup', { slot: 1, class: 'mage', name: '<b>' }],
  ['no name', { slot: 1, class: 'mage' }],
])('refuses %s', async (_, body) => {
  expect((await call('', ann, body)).status).toBe(400);
  expect(await list(ann)).toEqual([]);
});

test('deleting needs the name, and frees the slot', async () => {
  const { id = 0 } = await create(1);
  expect((await call('/delete', ann, { id })).status).toBe(400);
  expect((await call('/delete', ann, { id, name: 'borys' })).status).toBe(400);
  expect(await list(ann)).toHaveLength(1);

  expect((await call('/delete', ann, { id, name: 'Borys' })).status).toBe(204);
  expect(deleted).toEqual([id]);
  expect(await list(ann)).toEqual([]);
  expect((await create(1)).status).toBe(201);
});

test('nobody touches a character of another account', async () => {
  const { id = 0 } = await create(1);
  expect((await call('/delete', bob, { id, name: 'Borys' })).status).toBe(404);
  for (const made of ['1', -1, 2 ** 40, null])
    expect((await call('/delete', ann, { id: made, name: 'Borys' })).status).toBe(404);
  expect(await list(ann)).toHaveLength(1);
  expect(deleted).toEqual([]);
});

test('needs a session', async () => {
  expect((await call('')).status).toBe(401);
  expect((await create(1, 0)).status).toBe(401);
  expect((await call('/delete', 0, { id: 1, name: 'Borys' })).status).toBe(401);
});
