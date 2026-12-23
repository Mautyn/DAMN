import { isByReeve, Location, newProgress, Tile, wellAt } from '@damn/shared';
import { expect, test } from 'vitest';
import { createMootHall } from './mootHall.js';
import { nextWaypoint } from './route.js';
import { World } from './world.js';

const map = createMootHall();
const find = (tile: Tile) => {
  const at = map.tiles.indexOf(tile);
  return { x: (at % map.width) + 0.5, y: Math.floor(at / map.width) + 1 };
};

test('players enter the hall within reach of neither the reeve nor the door', () => {
  const world = new World(Location.mootHall);
  for (let i = 0; i < 50; i++) {
    const { player } = world.join(newProgress(), 'mage');
    expect(map.isSolid(Math.floor(player.x), Math.floor(player.y))).toBe(false);
    expect(isByReeve(map, player)).toBe(false);
    expect(wellAt(map, Location.mootHall, player)).toBeNull();
  }
});

test('the reeve and the door can be walked up to', () => {
  const start = { x: map.width / 2, y: map.height / 2 };
  const reeve = find(Tile.reeve);
  const desk = { x: reeve.x, y: reeve.y + 0.5 };
  expect(nextWaypoint(map, start, desk)).not.toBeNull();
  expect(isByReeve(map, desk)).toBe(true);
  const door = find(Tile.doormat);
  const mat = { x: door.x, y: door.y - 0.5 };
  expect(nextWaypoint(map, start, mat)).not.toBeNull();
  expect(wellAt(map, Location.mootHall, mat)).toBe(Location.town);
});
