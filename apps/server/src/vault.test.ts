import { isByChest, Location, newProgress, portalAt, Tile } from '@damn/shared';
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
    expect(portalAt(map, Location.vault, player)).toBeNull();
  }
});

test('the chest and the way out can be walked up to from the middle', () => {
  const x = map.width / 2;
  const walkable = (from: number, to: number) => {
    for (let y = from; y <= to; y++) expect(map.at(Math.floor(x), y)).toBe(Tile.cobble);
  };
  walkable(4, 8);
  expect(isByChest(map, { x, y: 4.5 })).toBe(true);
  expect(portalAt(map, Location.vault, { x, y: 8.5 })).toBe(Location.town);
});
