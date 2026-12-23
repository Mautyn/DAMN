import { expect, test } from 'vitest';
import { DUNGEONS } from './dungeon.js';
import { MONSTERS } from './monster.js';
import { Kind } from './protocol.js';
import { MAX_LEVEL } from './stats.js';
import { levelsIn, MONSTER_FREE, monsterLevelsAt, neighboursOf, ZONES } from './zone.js';

test('monsters get stronger slowly, and more levels live side by side farther away', () => {
  const levels = Array.from({ length: 800 }, (_, distance) => monsterLevelsAt(distance));
  for (const key of ['min', 'max'] as const) {
    const values = levels.map((range) => range[key]);
    expect(values).toEqual(values.toSorted((a, b) => a - b));
  }
  // Every level lives somewhere.
  for (let level = 1; level <= MAX_LEVEL; level++)
    expect(levels.some(({ min, max }) => min <= level && level <= max)).toBe(true);
  expect(monsterLevelsAt(MONSTER_FREE)).toEqual({ min: 1, max: 1 });
  expect(monsterLevelsAt(120).max - monsterLevelsAt(120).min).toBeGreaterThanOrEqual(4);
  expect(monsterLevelsAt(400).max - monsterLevelsAt(400).min).toBeGreaterThanOrEqual(8);
  expect(monsterLevelsAt(700)).toEqual({ min: 40, max: MAX_LEVEL });
});

test('neighbouring zones share levels and monsters', () => {
  ZONES.slice(1).forEach((zone, i) => {
    const before = ZONES[i] ?? zone;
    expect(levelsIn(zone).min).toBeLessThan(levelsIn(before).max);
    // Nobody visits the mighty.
    if (zone.mighty.length > 0) expect(neighboursOf(zone)).toEqual([]);
    else expect(neighboursOf(zone)).toEqual(expect.arrayContaining([...before.monsters]));
    expect(neighboursOf(before)).toEqual(expect.arrayContaining([...zone.monsters]));
  });
});

test.each(ZONES.map((zone, i) => ({ ...zone, end: ZONES[i + 1]?.from ?? 800 })))(
  '$name has its levels, its elite and either a group or mighty monsters',
  (zone) => {
    const { from, end, monsters, elite, group, mighty } = zone;
    expect(monsterLevelsAt(from).min).toBe(levelsIn(zone).min);
    expect(monsterLevelsAt(end - 0.1).max).toBe(levelsIn(zone).max);
    expect(MONSTERS[elite].rank).toBe('elite');
    expect(mighty.length > 0).toBe(group === null);
    if (group) {
      expect(MONSTERS[group.leader].rank).toBe('leader');
      expect(MONSTERS[group.minion].rank).toBe('minion');
    }
    for (const kind of mighty) expect(MONSTERS[kind].rank).toBe('mighty');
    for (const kind of monsters) expect(MONSTERS[kind].rank).toBe('regular');
  },
);

test('every monster is at home in exactly one zone or dungeon', () => {
  const zones = ZONES.flatMap(({ monsters, elite, group, mighty }) => [
    ...monsters,
    elite,
    ...(group ? [group.leader, group.minion] : []),
    ...mighty,
  ]);
  const dungeons = Object.values(DUNGEONS).flatMap(({ monsters, elite }) => [...monsters, elite]);
  // Minibosses live only in lairs and in wells that overflow, and a runaway anywhere in the
  // Outlands. A boss may have helpers that come only when it calls.
  const others = Object.entries(MONSTERS).filter(
    ([kind, { rank }]) =>
      !['miniboss', 'boss', 'runaway'].includes(rank) && Number(kind) !== Kind['lesser-striga'],
  );
  expect([...zones, ...dungeons].toSorted((a, b) => a - b)).toEqual(
    others.map(([kind]) => Number(kind)),
  );
});

test.each(Object.values(DUNGEONS))(
  'dungeon $level has its own monsters and is opened by one of its zone',
  ({ zone, opener, chance, monsters, elite, boss }) => {
    const home = ZONES.find(({ name }) => name === zone);
    expect([...(home?.monsters ?? []), home?.elite, ...(home?.mighty ?? [])]).toContain(opener);
    expect(chance).toBeGreaterThan(0);
    expect(monsters.map((kind) => MONSTERS[kind].rank)).toEqual(['regular', 'regular', 'regular']);
    expect(MONSTERS[elite].rank).toBe('elite');
    expect(MONSTERS[boss].rank).toBe('boss');
  },
);
