import { isByChest, Location, newProgress, sizeOf, Tile, TileMap, wellAt } from '@damn/shared';
import { expect, test } from 'vitest';
import { createVault } from './vault.js';
import { World } from './world.js';

const map = createVault();

test('players enter the vault within reach of neither the chest nor the way out', () => {
  const world = new World(Location.vault);
  for (let i = 0; i < 50; i++) {
    const { player } = world.join(newProgress(), 'mage');
    expect(map.isSolid(Math.floor(player.x), Math.floor(player.y))).toBe(false);
    expect(isByChest(map, player)).toBe(false);
    expect(wellAt(map, Location.vault, player)).toBeNull();
  }
});

test('the chest and the way out can be walked up to from the middle', () => {
  const x = map.width / 2;
  const walkable = (from: number, to: number) => {
    for (let y = from; y <= to; y++) expect(map.at(Math.floor(x), y)).toBe(Tile.cobble);
  };
  walkable(5, 9);
  expect(isByChest(map, { x, y: 5.5 })).toBe(true);
  // The ladder is to the right.
  for (let right = x; right < x + 8; right++)
    expect(map.at(Math.floor(right), 7)).toBe(Tile.cobble);
  expect(wellAt(map, Location.vault, { x: x + 8, y: 7.5 })).toBe(Location.town);
});

test('nobody can stand where the picture of a large object is', () => {
  const expected = new TileMap(map.width, map.height);
  map.tiles.forEach((tile, i) => {
    const [width, depth] = sizeOf(tile as Tile);
    if (width === 1) return;
    const x = i % map.width;
    const y = Math.floor(i / map.width);
    expected.fill(Tile.footprint, x - (width - 1) / 2, y - depth + 1, width, depth);
    expected.fill(tile as Tile, x, y);
  });
  const isLarge = (tile: number) => tile === Tile.footprint || sizeOf(tile as Tile)[0] > 1;
  expect(map.tiles.map((tile) => (isLarge(tile) ? tile : 0))).toEqual(expected.tiles);
});
