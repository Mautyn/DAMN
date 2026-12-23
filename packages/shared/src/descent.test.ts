import { expect, test } from 'vitest';
import { CURSE_IDS } from './curse.js';
import { below, CHOICES, DEEPER_LEVELS, topOf, type Descent } from './descent.js';
import { DUNGEONS, type DungeonLocation } from './dungeon.js';
import { Location } from './location.js';

test('only the dungeons of the Blacklands have others below them', () => {
  const deep = Object.keys(DUNGEONS)
    .map((id) => Number(id) as DungeonLocation)
    .filter(topOf);
  expect(deep).toEqual([Location.bottom, Location.nightmares, Location.treasury]);
  expect(topOf(Location.bottom)).toEqual({ depth: 0, level: 50, curses: [] });
});

test('every way down is another dungeon with stronger monsters and one more curse', () => {
  let level: Descent & { location: DungeonLocation } = {
    location: Location.bottom,
    depth: 0,
    level: 50,
    curses: [],
  };
  for (let depth = 1; depth <= CURSE_IDS.length + 2; depth++) {
    const { location, curses } = level;
    const ways = below(location, level);
    const left = CURSE_IDS.length - curses.length;
    expect(ways).toHaveLength(Math.max(1, Math.min(CHOICES, left)));
    for (const way of ways) {
      expect(way.location).not.toBe(location);
      expect(way).toMatchObject({ depth, level: level.level + DEEPER_LEVELS });
      expect(way.curses).toEqual(way.curse ? [...curses, way.curse] : curses);
      expect(new Set(way.curses).size).toBe(Math.min(depth, CURSE_IDS.length));
    }
    expect(new Set(ways.map(({ curse }) => curse)).size).toBe(ways.length);
    // Nobody has to take one of the worst at the beginning.
    if (depth === 1)
      expect(ways.every(({ curse }) => curse && CURSE_IDS.indexOf(curse) < 4)).toBe(true);
    level = ways[0] ?? level;
  }
});
