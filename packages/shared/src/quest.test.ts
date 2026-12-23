import { expect, test } from 'vitest';
import { MONSTERS } from './monster.js';
import {
  countKill,
  isQuestDone,
  QUEST_GRADES,
  questDay,
  QUESTS,
  questsFor,
  untilNextQuests,
} from './quest.js';
import { Kind } from './protocol.js';
import { MAX_LEVEL } from './stats.js';

test('the IDs differ and fit into a message', () => {
  expect(new Set(QUESTS.map(({ id }) => id)).size).toBe(QUESTS.length);
  for (const { id, amount } of QUESTS) {
    expect(id).toMatch(/^[a-z-]{1,40}$/);
    expect(amount).toBeGreaterThan(0);
    expect(amount).toBeLessThan(2 ** 16);
  }
});

test('every level has at least two missions of each grade', () => {
  for (let level = 1; level <= MAX_LEVEL; level++)
    for (const grade of QUEST_GRADES) {
      const fitting = QUESTS.filter(
        (quest) => quest.grade === grade && quest.levels.min <= level && level <= quest.levels.max,
      );
      expect(fitting.length, `${grade} on level ${level}`).toBeGreaterThanOrEqual(2);
    }
});

test('everyone of a level gets the same three missions, and others on other days', () => {
  const days = Array.from({ length: 30 }, (_, i) => questDay(new Date(Date.UTC(2027, 0, i + 1))));
  const seen = new Set(
    days.map((day) => {
      const quests = questsFor(day, 20);
      expect(quests).toEqual(questsFor(day, 20));
      expect(quests.day).toBe(day);
      expect(quests.list).toHaveLength(QUEST_GRADES.length);
      return quests.list.map(({ id }) => id).join();
    }),
  );
  expect(seen.size).toBeGreaterThan(5);
});

test('a kill counts only for the missions it fits, up to their amount', () => {
  const state = (id: string) => ({ id, count: 0, claimed: false });
  let quests = { day: '2027-01-01', list: ['drowners', 'meadows', 'bosses'].map(state) };
  const kill = { kind: Kind.drowner, rank: MONSTERS[Kind.drowner].rank, zone: 'Meadows' } as const;
  const counted = () => quests.list.map(({ count }) => count);
  quests = countKill(quests, kill) as typeof quests;
  expect(counted()).toEqual([1, 1, 0]);
  quests = countKill(quests, { ...kill, zone: 'Deepwood' }) as typeof quests;
  expect(counted()).toEqual([2, 1, 0]);
  quests = countKill(quests, { ...kill, kind: Kind['well-bies'], rank: 'boss' }) as typeof quests;
  expect(counted()).toEqual([2, 2, 1]);
  for (let i = 0; i < 50; i++) quests = countKill(quests, kill) as typeof quests;
  expect(counted()).toEqual([10, 30, 1]);
  expect(quests.list.every(isQuestDone)).toBe(true);
  // The same object tells the server that there is nothing to send.
  expect(countKill(quests, kill)).toBe(quests);
});

test('new missions come at midnight UTC', () => {
  expect(questDay(new Date('2026-12-23T23:59:59Z'))).toBe('2026-12-23');
  expect(untilNextQuests(new Date('2026-12-23T23:59:00Z'))).toBe(60_000);
});
