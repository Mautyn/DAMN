import { randomUUID } from 'node:crypto';
import {
  ALL_POSITIONS,
  BACKPACK_SLOTS,
  ELIXIR_LIMITS,
  ELIXIRS,
  itemFor,
  POSITIONS,
  STORAGE_SLOTS,
  type Carriable,
  type ItemKind,
} from '@damn/shared';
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
beforeEach(() => db.query('DELETE FROM items; DELETE FROM item_log; DELETE FROM elixirs'));
afterAll(() => db.close());

const basic = (kind: ItemKind, tier = 1) => itemFor('mage', kind, tier, 'basic');
const add = (item: Carriable = basic('ring')) => store.add(owner, randomUUID(), item);
const move = (from: number, to: number) => store.move(owner, 'mage', from, to);
/** What is where, for example `{ 4: 'ring-1' }`. */
const layout = (carried: Carried) =>
  Object.fromEntries(
    carried.flatMap((item, position) => (item ? [[position, item.item?.id ?? null]] : [])),
  );
const count = async (sql: string) =>
  Number(((await db.query(`SELECT count(*) AS n FROM ${sql}`)).rows as [{ n: unknown }])[0].n);

test('new items fill the backpack and then are refused', async () => {
  for (let i = 0; i < BACKPACK_SLOTS; i++) await add();
  const full = await store.load(owner);
  const positions = Array.from({ length: 24 }, (_, i) => String(i + 4));
  expect(Object.keys(layout(full))).toEqual(positions);
  expect(await add()).toEqual(full);
  expect(await count('items')).toBe(24);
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

const replace = (position: number, item: Carriable, id: string = randomUUID()) =>
  store.replace(owner, 'mage', position, id, item);

test('a new item takes the place of one in the backpack or of one that is worn', async () => {
  await add();
  const [ring] = (await store.load(owner)).slice(4);
  const swapped = await replace(4, basic('weapon', 2));
  expect(layout(swapped.carried)).toEqual({ 4: 'staff-2' });
  // The very same copy, which can lie on the ground and come back.
  expect(swapped.removed).toEqual(ring);
  expect(await replace(0, basic('weapon', 1))).toMatchObject({ removed: null });
  const { carried, removed } = await replace(0, basic('weapon', 3));
  expect(layout(carried)).toEqual({ 0: 'staff-3', 4: 'staff-2' });
  expect(removed?.item.id).toBe('staff-1');
  expect(await count('items')).toBe(2);
});

test('a new item is refused where it does not fit, and then nothing changes', async () => {
  await db.query(`INSERT INTO items (definition, account_id, character_id, place, slot)
    VALUES ('spoon-of-doom', 1, 1, 'backpack', 1)`);
  await add();
  const carried = await store.load(owner);
  const refused = { carried, removed: null };
  expect(await replace(0, itemFor('archer', 'weapon', 1, 'basic'))).toEqual(refused);
  expect(await replace(0, basic('ring'))).toEqual(refused);
  expect(await replace(3, ELIXIRS.hp)).toEqual(refused);
  // Unknown to this version, and the chest.
  expect(await replace(5, basic('ring'))).toEqual(refused);
  expect(await replace(POSITIONS, basic('ring'))).toEqual(refused);
  // The same item again.
  expect(await replace(6, basic('ring'), carried[4]?.id)).toEqual(refused);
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

test('an elixir becomes a permanent point and is gone', async () => {
  await add(ELIXIRS.attack);
  await add(ELIXIRS.speed);
  const { carried, elixirs } = await store.drink(owner, 'mage', 4);
  expect(layout(carried)).toEqual({ 5: 'elixir-speed' });
  expect(elixirs).toEqual({ attack: 1 });
  expect(await store.loadElixirs(owner)).toEqual({ attack: 1 });
  // Another character of the account has drunk nothing.
  expect(await store.loadElixirs({ accountId: 1, character: 2 })).toEqual({});
});

test('one elixir drunk by many requests at once counts once', async () => {
  await add(ELIXIRS.mana);
  await Promise.all(Array.from({ length: 10 }, () => store.drink(owner, 'mage', 4)));
  expect(await store.loadElixirs(owner)).toEqual({ mana: 1 });
});

test('nobody drinks more than the limit of the class, and the elixir stays', async () => {
  const limit = ELIXIR_LIMITS.mage.defence;
  for (let i = 0; i < limit; i++) {
    await add(ELIXIRS.defence);
    await store.drink(owner, 'mage', 4);
  }
  await add(ELIXIRS.defence);
  const { carried, elixirs } = await store.drink(owner, 'mage', 4);
  expect(elixirs).toEqual({ defence: limit });
  expect(layout(carried)).toEqual({ 4: 'elixir-defence' });
});

test('only an elixir that the character carries can be drunk, and none can be equipped', async () => {
  await add(ELIXIRS.hp);
  await add();
  for (let position = 0; position < 4; position++)
    expect(layout(await move(4, position))).toEqual({ 4: 'elixir-hp', 5: 'ring-1' });
  await store.drink(owner, 'mage', 5);
  await store.drink(owner, 'mage', 6);
  expect(layout(await move(4, POSITIONS))).toEqual({ 5: 'ring-1', [POSITIONS]: 'elixir-hp' });
  await store.drink(owner, 'mage', POSITIONS);
  expect(await store.loadElixirs(owner)).toEqual({});
});

test('an admin sets the elixirs that a character has drunk', async () => {
  const full = ELIXIR_LIMITS.mage;
  expect(await store.setElixirs(owner, { hp: 3 })).toEqual({ hp: 3 });
  expect(await store.setElixirs(owner, full)).toEqual(full);
  expect(await store.setElixirs(owner, { mana: 2 })).toEqual({ mana: 2 });
  expect(await store.setElixirs({ accountId: 1, character: 2 }, { hp: 1 })).toEqual({ hp: 1 });
  expect(await store.setElixirs(owner, {})).toEqual({});
  expect(await store.loadElixirs({ accountId: 1, character: 2 })).toEqual({ hp: 1 });
});
