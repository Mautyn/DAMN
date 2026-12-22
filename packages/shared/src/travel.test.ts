import { expect, test } from 'vitest';
import { Location } from './location.js';
import { Tile, TileMap } from './map.js';
import { portalAt } from './travel.js';

const map = new TileMap(20, 20);
map.fill(Tile.footprint, 9, 8, 3, 3);
map.fill(Tile.well, 10, 10);

test.each([
  ['below', 10.5, 11.4, true],
  ['below at the limit', 10.5, 12, true],
  ['too far below', 10.5, 12.1, false],
  ['above', 10.5, 8, true],
  ['above at the limit', 10.5, 7, true],
  ['too far above', 10.5, 6.9, false],
  ['left at the limit', 8, 9, true],
  ['too far left', 7.9, 9, false],
  ['right at the limit', 13, 9, true],
  ['too far right', 13.1, 9, false],
  ['past the corner', 12.9, 11.9, false],
])('a well is within reach from each side: %s', (_name, x, y, expected) => {
  expect(portalAt(map, Location.town, { x, y }) !== null).toBe(expected);
});

test('the wells of the town and the Outlands lead to each other', () => {
  const beside = { x: 10.5, y: 11.5 };
  expect(portalAt(map, Location.town, beside)).toBe(Location.outlands);
  expect(portalAt(map, Location.outlands, beside)).toBe(Location.town);
});
