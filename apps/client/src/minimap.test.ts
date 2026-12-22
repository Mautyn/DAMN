import { expect, test } from 'vitest';
import { markerAt } from './minimap.js';

test('a marker on the minimap is as far from the middle as the player in tiles', () => {
  const centre = { x: 100.9, y: 50.1 };
  const middle = markerAt(centre, centre);
  expect(middle).toEqual({ x: 40, y: 23 });
  expect(markerAt({ x: 103.2, y: 48.7 }, centre)).toEqual({ x: 43, y: 21 });
});

test('someone too far away is shown whole, on the edge in their direction', () => {
  expect(markerAt({ x: 500, y: 0 }, { x: 100, y: 100 })).toEqual({ x: 77, y: 2 });
});
