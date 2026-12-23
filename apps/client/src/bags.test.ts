import { expect, test } from 'vitest';
import { bagsOf } from './bags.js';

test('items on the same spot share a bag that looks like the rarest of them', () => {
  const bags = bagsOf([
    { id: 1, x: 5, y: 5, item: 'ring-0' },
    { id: 2, x: 4.4, y: 5, item: 'potion-health' },
    { id: 3, x: 5, y: 5, item: 'rare-bow-6' },
    { id: 4, x: 5, y: 5, item: 'bow-6' },
    { id: 5, x: 6, y: 5, item: 'bow-0' },
    { id: 6, x: 6, y: 5, item: 'unknown' },
    { id: 7, x: 7, y: 5, item: 'elixir-hp' },
  ]);
  expect(bags.map(({ at, rarity, items }) => [at.x, rarity, items.map(({ id }) => id)])).toEqual([
    [5, 'rare', [1, 3, 4]],
    [6, 'basic', [5]],
    [7, 'rare', [7]],
  ]);
});
