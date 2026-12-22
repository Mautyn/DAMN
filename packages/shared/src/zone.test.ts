import { expect, test } from 'vitest';
import { MONSTERS } from './monster.js';
import { Kind } from './protocol.js';
import { MAX_LEVEL } from './stats.js';
import { MONSTER_FREE, monsterLevelAt, ZONES } from './zone.js';

test('monsters get stronger with distance, level by level, until the last zone', () => {
  const levels = Array.from({ length: 400 }, (_, distance) => monsterLevelAt(distance));
  expect([...new Set(levels)]).toEqual(Array.from({ length: MAX_LEVEL }, (_, i) => i + 1));
  expect(levels).toEqual(levels.toSorted((a, b) => a - b));
  expect(monsterLevelAt(MONSTER_FREE)).toBe(1);
  expect(monsterLevelAt(300)).toBe(MAX_LEVEL);
});

test.each(ZONES.map((zone, i) => ({ ...zone, end: ZONES[i + 1]?.from ?? 400 })))(
  '$name has its levels, its elite and its group',
  ({ from, end, levels, monsters, elite, group }) => {
    expect(monsterLevelAt(from)).toBe(levels.min);
    expect(monsterLevelAt(end - 0.1)).toBe(levels.max);
    expect(MONSTERS[elite].rank).toBe('elite');
    expect(MONSTERS[group.leader].rank).toBe('leader');
    expect(MONSTERS[group.minion].rank).toBe('minion');
    for (const kind of monsters) expect(MONSTERS[kind].rank).toBe('regular');
  },
);

test('every monster lives in exactly one zone', () => {
  const kinds = ZONES.flatMap(({ monsters, elite, group }) => [
    ...monsters,
    elite,
    group.leader,
    group.minion,
  ]);
  // Minibosses live only in lairs and bosses in dungeons, some with helpers of their own.
  const others = Object.entries(MONSTERS).filter(
    ([kind, { rank }]) =>
      rank !== 'miniboss' && rank !== 'boss' && Number(kind) !== Kind['lesser-striga'],
  );
  expect(kinds.toSorted((a, b) => a - b)).toEqual(others.map(([kind]) => Number(kind)));
});
