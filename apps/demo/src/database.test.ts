import { expect, test, vi } from 'vitest';
import { openDatabase } from './database.js';

// Every test starts whole databases, which takes seconds when other tests run at the same time.
vi.setConfig({ testTimeout: 30_000 });

test('a database restored from a save has the same rows and gives out new IDs', async () => {
  const first = await openDatabase();
  await first.db.query(
    `INSERT INTO accounts (email, nickname, password_hash) VALUES ('a@example.com', 'It''s', '');
     INSERT INTO characters (account_id, slot, class, name, xp) VALUES (1, 1, 'mage', 'Ada', 12);
     INSERT INTO characters (account_id, slot, class, name) VALUES (1, 2, 'archer', 'Bo')`,
  );
  const save = await first.dump();
  if (!save) throw new Error('Nothing was dumped');

  const second = await openDatabase(save);
  expect(await second.dump()).toEqual(save);
  const { rows } = await second.db.query(
    `INSERT INTO characters (account_id, slot, class, name) VALUES (1, 3, 'mage', 'Cy')
     RETURNING id`,
  );
  expect(rows).toEqual([{ id: 3 }]);
});

test('the history of items is not saved, also when an older save has it', async () => {
  const log = `[{"id":1,"item_id":"00000000-0000-0000-0000-000000000001","definition":"sword-1",
    "action":"create","account_id":1,"character_id":1,"place":"backpack","slot":0,
    "created_at":"2026-12-22T12:00:00Z"}]`;
  const first = await openDatabase();
  const save = await first.dump();
  if (!save) throw new Error('Nothing was dumped');
  expect(save.tables.map(({ name }) => name)).not.toContain('item_log');

  const old = { ...save, tables: [...save.tables, { name: 'item_log', rows: log }] };
  const second = await openDatabase(old);
  expect((await second.db.query('SELECT id FROM item_log')).rows).toEqual([]);
  expect(await second.dump()).toEqual(save);
});

test('nothing is saved in the middle of a transaction', async () => {
  const { db, dump } = await openDatabase();
  await db.query('BEGIN');
  expect(await dump()).toBeNull();
  await db.query('ROLLBACK');
  expect(await dump()).not.toBeNull();
});
