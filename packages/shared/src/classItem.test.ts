import { expect, test } from 'vitest';
import { CLASSES } from './character.js';
import { CLASS_ITEMS, strengthen, toTicks } from './classItem.js';
import { MANA_REGENERATION } from './formulas.js';
import { MAX_TIER } from './itemModels.js';
import { MAX_LEVEL, statsOf } from './stats.js';

test('mana limits class items: a few uses in a row, and then no more than half of the time', () => {
  for (const { id } of CLASSES) {
    const { duration, cooldown, mana } = CLASS_ITEMS[id];
    expect(cooldown).toBeLessThanOrEqual(1);
    expect(statsOf(id, 1).mana / mana).toBeGreaterThanOrEqual(3);
    const secondsPerUse = mana / (statsOf(id, MAX_LEVEL).mana * MANA_REGENERATION);
    expect(duration / secondsPerUse).toBeLessThan(0.55);
    // Whoever keeps using the item runs out of mana soon, also on the highest level.
    const { mana: full } = statsOf(id, MAX_LEVEL);
    expect(full / (mana - full * MANA_REGENERATION * cooldown)).toBeLessThan(12);
    // Whole ticks, or the client and the server would count differently.
    expect(toTicks(duration) / toTicks(1)).toBe(duration);
    expect(toTicks(cooldown) / toTicks(1)).toBe(cooldown);
  }
});

test('a better tier strengthens the effect, but protection and slowing stay below 100%', () => {
  expect(strengthen(0.3, 0)).toBe(0.3);
  // A rare item counts as about one tier more than the highest.
  expect(strengthen(CLASS_ITEMS.welldigger.protection, MAX_TIER + 1)).toBeLessThan(0.6);
  expect(strengthen(CLASS_ITEMS.archer.slow, MAX_TIER + 1)).toBeLessThan(0.8);
});
