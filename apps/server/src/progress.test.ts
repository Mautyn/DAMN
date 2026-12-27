import { ELIXIRS, itemFor, newProgress, xpToNext } from '@damn/shared';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createProgressStore } from './progress.js';

/** A database with one character, which can stop answering or fail. */
let row = newProgress();
let failing = false;
let release: (() => void)[] | null = null;
const db = {
  async query(sql: string, params?: unknown[]) {
    if (release) await new Promise<void>((done) => release?.push(done));
    if (failing) throw new Error('No database');
    if (sql.startsWith('SELECT'))
      return { rows: params?.[1] === 1 ? [{ class: 'mage', ...row }] : [] };
    const [, level, xp, points, luck, healthPotions, manaPotions, ...rest] = params as number[];
    const [deaths, bosses, lastPlace, storedQuests, coins, storedNemesis, unlocks, dye, reward] =
      rest as unknown[];
    const quests = JSON.parse(storedQuests as string) as unknown;
    const nemesis = JSON.parse((storedNemesis as string | null) ?? 'null') as unknown;
    const history = {
      deaths,
      bosses,
      lastPlace,
      quests,
      coins,
      nemesis,
      unlocks,
      dye,
      reward: JSON.parse(reward as string) as unknown,
    };
    const { newcomer } = row;
    const basics = { level, xp, points, luck, healthPotions, manaPotions, newcomer };
    row = { ...basics, ...history } as typeof row;
    return { rows: [] };
  },
};
const withXp = (xp: number) => ({ ...newProgress(), xp });

beforeEach(() => {
  row = newProgress();
  failing = false;
  release = null;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

test('the newest save wins, also when the database is slow', async () => {
  const store = createProgressStore(db);
  release = [];
  const progress = withXp(1);
  const first = store.save(5, progress);
  // Changes after the call belong to the next save.
  progress.xp = 2;
  const second = store.save(5, progress);
  expect(release).toHaveLength(1);
  const waiting = release;
  release = null;
  waiting.forEach((done) => done());
  await Promise.all([first, second]);
  expect(row.xp).toBe(2);
});

test('a failed save is repeated, and the character cannot be loaded before that', async () => {
  const store = createProgressStore(db);
  failing = true;
  await store.save(5, withXp(3));
  await expect(store.load(1, 5)).rejects.toThrow('not saved yet');
  failing = false;
  expect(await store.load(1, 5)).toEqual({ class: 'mage', progress: withXp(3) });

  failing = true;
  await store.save(5, withXp(4));
  failing = false;
  await store.retry();
  expect(row.xp).toBe(4);
});

test('XP saved when levels were more expensive becomes levels', async () => {
  row = { ...newProgress(), level: 5, xp: xpToNext(5) + 7 };
  const loaded = await createProgressStore(db).load(1, 5);
  expect(loaded?.progress).toMatchObject({ level: 6, xp: 7 });
});

test('a held reward is saved, without what this version does not know', async () => {
  const store = createProgressStore(db);
  const reward = [
    { id: 'a', item: ELIXIRS.hp },
    { id: 'b', item: itemFor('mage', 'weapon', 3, 'rare') },
  ];
  await store.save(5, { ...newProgress(), reward });
  expect((await store.load(1, 5))?.progress.reward).toEqual(reward);
  row = { ...newProgress(), reward: [{ id: 'c', item: 'sword-of-tomorrow' }] as never };
  expect((await store.load(1, 5))?.progress.reward).toEqual([]);
});

test('only the account of the character loads it', async () => {
  const store = createProgressStore(db);
  expect(await store.load(1, 5)).toEqual({ class: 'mage', progress: newProgress() });
  expect(await store.load(2, 5)).toBeNull();
});
