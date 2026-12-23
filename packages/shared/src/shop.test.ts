import { expect, test } from 'vitest';
import { rollCoins } from './coins.js';
import { ALL_POSITIONS } from './item.js';
import { DYES, WARES, waresOf } from './shop.js';

test('everything for sale has an ID of its own and a whole price', () => {
  expect(new Set(WARES.map(({ id }) => id)).size).toBe(WARES.length);
  for (const { price } of WARES) expect(Number.isInteger(price) && price > 0).toBe(true);
  expect(waresOf('dyes').map(({ id }) => id)).toEqual(DYES.map((dye) => `dye-${dye}`));
});

test('all positions fit in one byte, also with every page of the chest', () => {
  expect(ALL_POSITIONS).toBeLessThanOrEqual(255);
});

test('coins grow with the level and shrink with the share of the reward', () => {
  const roll = (level: number, share: number, luck = 0) =>
    rollCoins({ rank: 'regular', level }, share, () => luck);
  expect(roll(0, 1)).toBe(3);
  expect(roll(10, 1)).toBe(6);
  expect(roll(10, 0.5)).toBe(3);
  expect(roll(10, 1, 0.99)).toBe(0);
});
