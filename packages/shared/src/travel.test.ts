import { expect, test } from 'vitest';
import { Location } from './location.js';
import { Tile, TileMap } from './map.js';
import { isByChest, portalAt, wellAt } from './travel.js';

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
  expect(wellAt(map, Location.town, { x, y }) !== null).toBe(expected);
});

test('the wells of the town and the Outlands lead to each other', () => {
  const beside = { x: 10.5, y: 11.5 };
  expect(wellAt(map, Location.town, beside)).toBe(Location.outlands);
  expect(wellAt(map, Location.outlands, beside)).toBe(Location.town);
});

test('the nearest open portal within reach is the one to enter', () => {
  const portal = (id: number, x: number) => ({ id, x, y: 5, to: Location.crypt, isFull: false });
  const portals = [portal(1, 5), portal(2, 7)];
  expect(portalAt(portals, { x: 6.2, y: 5 })?.id).toBe(2);
  expect(portalAt(portals, { x: 5, y: 6.5 })?.id).toBe(1);
  expect(portalAt(portals, { x: 5, y: 6.6 })).toBeNull();
});

test('the door of the vault leads in from the town and its hatch leads out', () => {
  const town = new TileMap(20, 20);
  town.fill(Tile.footprint, 8, 7, 5, 4);
  town.fill(Tile.vault, 10, 10);
  expect(wellAt(town, Location.town, { x: 8, y: 11.5 })).toBe(Location.vault);
  expect(wellAt(town, Location.town, { x: 14.1, y: 9 })).toBeNull();
  const vault = new TileMap(20, 20);
  vault.fill(Tile.vaultHatch, 10, 10);
  expect(wellAt(vault, Location.vault, { x: 10.5, y: 11.5 })).toBe(Location.town);
  expect(wellAt(vault, Location.vault, { x: 10.5, y: 12.1 })).toBeNull();
});

test('the chest is within reach from a tile away', () => {
  const vault = new TileMap(20, 20);
  vault.fill(Tile.footprint, 9, 9, 3, 2);
  vault.fill(Tile.chest, 10, 10);
  expect(isByChest(vault, { x: 10.5, y: 12 })).toBe(true);
  expect(isByChest(vault, { x: 10.5, y: 12.1 })).toBe(false);
  expect(wellAt(vault, Location.vault, { x: 10.5, y: 11.5 })).toBeNull();
});

test('between two doors the nearer one opens', () => {
  const town = new TileMap(20, 20);
  town.fill(Tile.mootHall, 6, 6);
  town.fill(Tile.vault, 9, 11);
  // The vault takes the tiles from 7 to 11 and from 8 on.
  expect(wellAt(town, Location.town, { x: 6.5, y: 7.2 })).toBe(Location.mootHall);
  expect(wellAt(town, Location.town, { x: 7.2, y: 7.8 })).toBe(Location.vault);
});
