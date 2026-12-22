import { expect, test } from 'vitest';
import { CLASSES } from './character.js';
import { CLASS_ITEMS, strengthen, toTicks } from './classItem.js';
import { MAX_TIER } from './itemModels.js';

test('no class item can work all the time', () => {
  for (const { id } of CLASSES) {
    const { duration, cooldown } = CLASS_ITEMS[id];
    expect(cooldown).toBeGreaterThan(2 * duration);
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
