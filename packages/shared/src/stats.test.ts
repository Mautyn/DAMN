import { expect, test } from 'vitest';
import { CLASSES } from './character.js';
import { MAX_LEVEL, statsOf } from './stats.js';

test('stats go from the first to the last value of the table in equal steps', () => {
  expect(statsOf('warrior', 1)).toEqual({
    hp: 150,
    mana: 100,
    attack: 12,
    defence: 6,
    speed: 6.6,
    dexterity: 10,
  });
  expect(statsOf('mage', MAX_LEVEL)).toEqual({
    hp: 629,
    mana: 240,
    attack: 104,
    defence: 17,
    speed: 7.2,
    dexterity: 34,
  });
  expect(statsOf('welldigger', 2).hp).toBe(195);
  expect(statsOf('welldigger', 11).hp).toBe(420);
});

test.each(CLASSES.map(({ id }) => id))('every level makes the %s better in everything', (id) => {
  for (let level = 2; level <= MAX_LEVEL; level++) {
    const before = statsOf(id, level - 1);
    const after = statsOf(id, level);
    for (const stat of Object.keys(after) as (keyof typeof after)[])
      expect(after[stat]).toBeGreaterThan(before[stat]);
  }
});
