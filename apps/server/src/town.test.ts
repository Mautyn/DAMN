import { Kind, Location, newProgress, Tile, TileMap, type Vector } from '@damn/shared';
import { expect, test } from 'vitest';
import { nextWaypoint } from './route.js';
import { createTown } from './town.js';
import { World } from './world.js';

/** Width and height in tiles and the ground, by the bottom middle tile. */
const LARGE = new Map<Tile, [number, number, Tile]>([
  [Tile.well, [3, 3, Tile.footprint]],
  [Tile.vault, [5, 4, Tile.footprint]],
  [Tile.rankingBoard, [3, 2, Tile.footprint]],
  [Tile.cottage, [3, 3, Tile.grassFootprint]],
  [Tile.ruin, [3, 3, Tile.grassFootprint]],
  [Tile.inn, [7, 5, Tile.grassFootprint]],
  [Tile.smithy, [5, 4, Tile.grassFootprint]],
  [Tile.stallFood, [3, 3, Tile.footprint]],
  [Tile.stallMagic, [3, 3, Tile.footprint]],
  [Tile.stallCloth, [3, 3, Tile.footprint]],
  [Tile.stallFruit, [3, 3, Tile.footprint]],
  [Tile.flowerbed, [3, 1, Tile.footprint]],
  [Tile.cart, [3, 2, Tile.grassFootprint]],
]);
const FOOTPRINTS = new Set<Tile>([Tile.footprint, Tile.grassFootprint]);

const map = createTown();
const spawn = { x: map.width / 2, y: map.height / 2 };

function find(wanted: Tile) {
  const found: Vector[] = [];
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) if (map.at(x, y) === wanted) found.push({ x, y });
  return found;
}

test('nobody can stand behind a large object, where it would hide them', () => {
  const expected = new TileMap(map.width, map.height);
  for (const [tile, [width, height, footprint]] of LARGE)
    for (const { x, y } of find(tile)) {
      expected.fill(footprint, x - (width - 1) / 2, y - height + 1, width, height);
      expected.fill(tile, x, y);
    }
  // Players can stand next to its trunk, but not behind its crown.
  for (const { x, y } of find(Tile.linden)) expected.fill(Tile.grassFootprint, x - 1, y - 2, 3, 2);
  const large = (of: TileMap) =>
    ([...of.tiles] as Tile[]).map((tile) => (FOOTPRINTS.has(tile) || LARGE.has(tile) ? tile : 0));
  expect(large(map)).toEqual(large(expected));
});

test('the middle of the square is free', () => {
  for (let y = spawn.y - 3; y < spawn.y + 6; y++)
    for (let x = Math.floor(spawn.x) - 2; x <= spawn.x + 2; x++)
      expect(map.isSolid(x, y), `${x}, ${y}`).toBe(false);
});

test('flowers and the cat stand in nobody’s way', () => {
  for (const tile of [Tile.flowers, Tile.cat]) {
    const found = find(tile);
    expect(found.length).toBeGreaterThan(0);
    for (const { x, y } of found) expect(map.isSolid(x, y)).toBe(false);
  }
});

test.each([
  ['well', Tile.well],
  ['vault', Tile.vault],
  ['ranking board', Tile.rankingBoard],
  ['inn', Tile.inn],
  ['smithy', Tile.smithy],
  ['food stall', Tile.stallFood],
  ['magic stall', Tile.stallMagic],
  ['cloth stall', Tile.stallCloth],
  ['fruit stall', Tile.stallFruit],
])('there is one %s and players can walk up to it', (_name, tile) => {
  const [object, ...others] = find(tile);
  expect(others).toEqual([]);
  if (!object) throw new Error('It is missing');
  expect(nextWaypoint(map, spawn, { x: object.x + 0.5, y: object.y + 1.5 })).not.toBeNull();
});

test('players enter a town without monsters', () => {
  const world = new World(Location.town);
  const { instance, player } = world.join(newProgress(), 'mage');
  expect(instance.location).toBe(Location.town);
  expect(instance.monsters.size).toBe(0);
  expect(map.isSolid(Math.floor(player.x), Math.floor(player.y))).toBe(false);
  expect(instance.near(player)).toMatchObject([{ kind: Kind.player }]);
});

test('entering the town heals to full', () => {
  const world = new World(Location.town);
  const { instance: town, player } = world.join(newProgress(), 'mage');
  const full = player.hp;
  const outlands = new World(Location.outlands).join(newProgress(), 'mage').instance;

  player.hp = 1;
  outlands.enter(player);
  expect(player.hp).toBe(1);
  town.enter(player);
  expect(player.hp).toBe(full);
});

test('a shot in town is ignored', () => {
  const world = new World(Location.town);
  const { instance, player } = world.join(newProgress(), 'mage');
  instance.queueShot(player, 0);
  world.tick();
  expect(instance.projectiles.size).toBe(0);
  expect(player.shots).toEqual([]);
});
