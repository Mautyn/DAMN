import { PGlite } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { migrate, type Db } from './migrate.js';
import { migrations } from './migrations.js';

/** PostgreSQL compiled to WebAssembly, so the tests need no running database. */
const pglite = new PGlite();
const db: Db = {
  query: async (sql, params) =>
    params ? pglite.query(sql, params) : ((await pglite.exec(sql)).at(-1) ?? { rows: [] }),
};
const rows = async (sql: string, params?: unknown[]) => (await db.query(sql, params)).rows;

let first: string[];
beforeAll(async () => {
  first = await migrate(db);
  await db.query(`
    INSERT INTO accounts (email, nickname, password_hash)
      VALUES ('a@example.com', 'Ann', 'x'), ('b@example.com', 'Bob', 'x');
    INSERT INTO characters (account_id, slot, class)
      VALUES (1, 1, 'archer'), (1, 2, 'mage'), (2, 1, 'shade');
  `);
});
afterAll(() => pglite.close());
beforeEach(() => db.query('BEGIN'));
afterEach(() => db.query('ROLLBACK'));

const ITEM = '00000000-0000-0000-0000-000000000001';
const insert = (
  account: number,
  character: number | null,
  place: string,
  slot: number,
  id: string | null = null,
) =>
  db.query(
    `INSERT INTO items (id, definition, account_id, character_id, place, slot)
     VALUES (coalesce($1, gen_random_uuid()), 'bow', $2, $3, $4, $5)`,
    [id, account, character, place, slot],
  );

test('applies each migration once', async () => {
  expect(first).toEqual(migrations.map((m) => m.name));
  // Not inside the transaction of the other tests, because migrate opens its own.
  await db.query('ROLLBACK');
  expect(await migrate(db)).toEqual([]);
});

test('a failing migration changes nothing', async () => {
  await db.query('ROLLBACK');
  const broken = [
    ...migrations,
    { name: 'two', sql: 'CREATE TABLE half_done (id int)' },
    { name: 'three', sql: 'SELECT no_such_column' },
  ];
  await expect(migrate(db, broken)).rejects.toThrow('no_such_column');
  expect(await rows("SELECT to_regclass('half_done') AS t")).toEqual([{ t: null }]);
  expect(await rows('SELECT name FROM schema_migrations')).toHaveLength(migrations.length);
});

test('an item cannot be in two places at once', async () => {
  await insert(1, 1, 'equipped', 0, ITEM);
  await db.query('SAVEPOINT s');
  await expect(insert(1, null, 'storage', 0, ITEM)).rejects.toThrow('items_pkey');
  await db.query('ROLLBACK TO s');

  await db.query("UPDATE items SET place = 'storage', character_id = NULL, slot = 5");
  expect(await rows('SELECT character_id, place, slot FROM items')).toEqual([
    { character_id: null, place: 'storage', slot: 5 },
  ]);
});

test.each([
  ['in storage and on a character', 1, 1, 'storage', 0],
  ['equipped by nobody', 1, null, 'equipped', 0],
  ['carried by nobody', 1, null, 'backpack', 0],
  ['in an unknown place', 1, 1, 'ground', 0],
  ['past the equipment slots', 1, 1, 'equipped', 4],
  ['past the backpack', 1, 1, 'backpack', 8],
  ['past the storage', 1, null, 'storage', 24],
])('an item cannot be %s', async (_, account, character, place, slot) => {
  await expect(insert(account, character, place, slot)).rejects.toThrow('items_place_check');
});

test('an item cannot be on a character of another account', async () => {
  await expect(insert(1, 3, 'backpack', 0)).rejects.toThrow('foreign key');
});

test.each([
  ['on a character', 1, 'backpack'],
  ['in storage', null, 'storage'],
] as const)('a slot %s holds one item', async (_, character, place) => {
  await insert(1, character, place, 0);
  await expect(insert(1, character, place, 0)).rejects.toThrow('items_one_per_slot');
});

test('two items can swap slots in one statement', async () => {
  await insert(1, 1, 'backpack', 0, ITEM);
  await insert(1, 1, 'backpack', 1);
  await db.query('UPDATE items SET slot = 1 - slot');
  expect(await rows('SELECT slot FROM items WHERE id = $1', [ITEM])).toEqual([{ slot: 1 }]);
});

test('the log keeps the history of an item, also after its owner is gone', async () => {
  await insert(1, 1, 'backpack', 0, ITEM);
  await db.query('UPDATE items SET slot = 0'); // Nothing moved.
  await db.query("UPDATE items SET place = 'equipped'");
  await db.query('DELETE FROM accounts WHERE id = 1');
  expect(await rows('SELECT action, place, item_id FROM item_log ORDER BY id')).toEqual([
    { action: 'create', place: 'backpack', item_id: ITEM },
    { action: 'move', place: 'equipped', item_id: ITEM },
    { action: 'delete', place: 'equipped', item_id: ITEM },
  ]);
});

test('deleting a character keeps the storage', async () => {
  await insert(1, 1, 'backpack', 0);
  await insert(1, null, 'storage', 0);
  await db.query('DELETE FROM characters WHERE id = 1');
  expect(await rows('SELECT place FROM items')).toEqual([{ place: 'storage' }]);
});

test('an account has three character slots', async () => {
  await expect(
    db.query("INSERT INTO characters (account_id, slot, class) VALUES (1, 4, 'mage')"),
  ).rejects.toThrow('check constraint');
});
