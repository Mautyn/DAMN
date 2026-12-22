import { randomUUID } from 'node:crypto';
import { ALL_POSITIONS, itemFor, POSITIONS, STORAGE_SLOTS, type ItemKind } from '@damn/shared';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { migrate } from './db/migrate.js';
import { openPglite } from './db/open.js';
import { createItemStore, type Carried } from './items.js';

const db = await openPglite('memory://');
const store = createItemStore(db);
/** A mage. */
let owner: { accountId: number; character: number };

beforeAll(async () => {
  await migrate(db);
  await db.query(`
    INSERT INTO accounts (email, nickname, password_hash) VALUES ('a@example.com', 'Ann', 'x');
    INSERT INTO characters (account_id, slot, class) VALUES (1, 1, 'mage'), (1, 2, 'archer');
  `);
  owner = { accountId: 1, character: 1 };
});
beforeEach(() => db.query('DELETE FROM items; DELETE FROM item_log'));
afterAll(() => db.close());

const basic = (kind: ItemKind, tier = 1) => itemFor('mage', kind, tier, 'basic');
const add = (item = basic('ring')) => store.add(owner, randomUUID(), item);
const move = (from: number, to: number) => store.move(owner, 'mage', from, to);
/** What is where, for example `{ 4: 'ring-1' }`. */
const layout = (carried: Carried) =>
  Object.fromEntries(
    carried.flatMap((item, position) => (item ? [[position, item.item?.id ?? null]] : [])),
  );
const count = async (sql: string) =>
  Number(((await db.query(`SELECT count(*) AS n FROM ${sql}`)).rows as [{ n: unknown }])[0].n);

test('new items fill the backpack and then are refused', async () => {
  for (let i = 0; i < 8; i++) await add();
  const full = await store.load(owner);
  expect(Object.keys(layout(full))).toEqual(['4', '5', '6', '7', '8', '9', '10', '11']);
  expect(await add()).toEqual(full);
  expect(await count('items')).toBe(8);
  expect(await store.load({ accountId: 1, character: 2 })).toEqual(Array(ALL_POSITIONS).fill(null));
});

test('one item picked up by many requests at once exists once', async () => {
  const id = randomUUID();
  const results = await Promise.all(
    Array.from({ length: 20 }, () => store.add(owner, id, basic('ring'))),
  );
  expect(layout(results.at(-1) as Carried)).toEqual({ 4: 'ring-1' });
  expect(await count('items')).toBe(1);
  expect(await count("item_log WHERE action = 'create'")).toBe(1);
});

test('different items picked up at once get different slots', async () => {
  const kinds = ['weapon', 'classItem', 'armour', 'ring'] as const;
  await Promise.all(kinds.map((kind) => add(basic(kind))));
  expect(layout(await store.load(owner))).toEqual({
    4: 'staff-1',
    5: 'tome-1',
    6: 'armour-1',
    7: 'ring-1',
  });
});

test('equipping swaps with what is worn, and unequipping puts it back', async () => {
  await add(basic('weapon', 1));
  expect(layout(await move(4, 0))).toEqual({ 0: 'staff-1' });
  await add(basic('weapon', 2));
  const before = await store.load(owner);
  const after = await move(4, 0);
  expect(layout(after)).toEqual({ 0: 'staff-2', 4: 'staff-1' });
  // The very same copies.
  expect([after[0], after[4]]).toEqual([before[4], before[0]]);
  expect(layout(await move(0, 11))).toEqual({ 4: 'staff-1', 11: 'staff-2' });
});

test.each([
  ['into the slot of another kind', 5, 0],
  ['of another class', 4, 0],
  ['by swapping with an item that does not fit', 3, 5],
  ['from an empty slot', 8, 9],
  ['onto itself', 4, 4],
])('refuses to move an item %s', async (_name, from, to) => {
  await add(itemFor('archer', 'weapon', 1, 'basic'));
  await add(basic('armour'));
  await add();
  await move(6, 3);
  const before = await store.load(owner);
  expect(layout(before)).toEqual({ 3: 'ring-1', 4: 'bow-1', 5: 'armour-1' });
  expect(await move(from, to)).toEqual(before);
});

test('dropping and moving at once never makes a second copy', async () => {
  for (let round = 0; round < 10; round++) {
    await add();
    const [a, , b] = await Promise.all([
      store.remove(owner, 4),
      move(4, 3),
      store.remove(owner, 4),
      move(3, 4),
      move(4, 5),
    ]);
    expect([a.removed, b.removed].filter(Boolean)).toHaveLength(1);
    expect(await count('items')).toBe(0);
  }
});

test('an item unknown to this version keeps its place and is left alone', async () => {
  await db.query(`INSERT INTO items (definition, account_id, character_id, place, slot)
    VALUES ('spoon-of-doom', 1, 1, 'backpack', 0)`);
  await add();
  const expected = { 4: null, 5: 'ring-1' };
  expect(layout(await move(4, 6))).toEqual(expected);
  expect(layout(await move(5, 4))).toEqual(expected);
  expect(await store.remove(owner, 4)).toMatchObject({ removed: null });
  expect(layout(await store.load(owner))).toEqual(expected);
});

test('a failed change does not block the next one', async () => {
  let failing = true;
  const flaky = createItemStore({
    query: (sql, params) =>
      failing ? Promise.reject(new Error('No database')) : db.query(sql, params),
  });
  const failed = flaky.add(owner, randomUUID(), basic('ring'));
  await expect(failed).rejects.toThrow('No database');
  await flaky.idle();
  failing = false;
  expect(layout(await flaky.add(owner, randomUUID(), basic('ring')))).toEqual({ 4: 'ring-1' });
});

/** The first slot of the chest. */
const CHEST = POSITIONS;

test('an item stored by one character can be taken by another', async () => {
  const archer = { accountId: 1, character: 2 };
  await add();
  expect(layout(await move(4, CHEST + 5))).toEqual({ [CHEST + 5]: 'ring-1' });
  expect(layout(await store.load(archer))).toEqual({ [CHEST + 5]: 'ring-1' });
  expect(layout(await store.move(archer, 'archer', CHEST + 5, 4))).toEqual({ 4: 'ring-1' });
  expect(layout(await store.load(owner))).toEqual({});
  expect(await count('items WHERE character_id = 2')).toBe(1);
});

test('swaps with the chest keep the class rules, and nothing is dropped from it', async () => {
  await add(basic('weapon'));
  await move(4, CHEST);
  await add(basic('ring'));
  // A ring cannot take the place of a weapon.
  expect(layout(await move(CHEST, 4))).toEqual({ 4: 'staff-1', [CHEST]: 'ring-1' });
  expect(layout(await move(CHEST, 3))).toEqual({ 3: 'ring-1', 4: 'staff-1' });
  await move(4, CHEST);
  expect((await store.remove(owner, CHEST)).removed).toBeNull();
  expect(await count('items')).toBe(2);
});

test('a full chest does not count against the backpack', async () => {
  for (let slot = 0; slot < STORAGE_SLOTS; slot++) {
    await add();
    await move(4, CHEST + slot);
  }
  expect(layout(await add())[4]).toBe('ring-1');
  expect(await count('items')).toBe(STORAGE_SLOTS + 1);
});
