import {
  encodeServerMessage,
  isBlocked,
  Location,
  MONSTER_FREE,
  Tile,
  TileMap,
  ZONES,
  type Vector,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { isIn, LAIRS, planLairs } from './lairs.js';
import { createOutlands, generateOutlands, OUTLANDS_SIZE, reachable } from './outlands.js';

const CENTRE = OUTLANDS_SIZE / 2;
const { map, monsters: everyone, lairs } = createOutlands();
/** Those outside of lairs. */
const monsters = everyone.filter(({ lair }) => !lair);
const GROUNDS = [Tile.grass, Tile.deepwood, Tile.mire, Tile.cinderlands, Tile.blacklands];

/** How often each tile appears between two distances from the starting point. */
function count(from: number, to: number) {
  const counts = new Map<Tile, number>();
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      const distance = Math.hypot(x + 0.5 - CENTRE, y + 0.5 - CENTRE);
      if (distance < from || distance >= to) continue;
      counts.set(map.at(x, y), (counts.get(map.at(x, y)) ?? 0) + 1);
    }
  return counts;
}

test('every copy has the same map, but its own', () => {
  const { map: other } = createOutlands();
  expect(other.tiles).toEqual(map.tiles);
  expect(other.tiles).not.toBe(map.tiles);
});

test.each(ZONES.map(({ name, from }, i) => ({ name, from, ground: GROUNDS[i] as Tile, i })))(
  '$name is a ring with its own ground',
  ({ from, ground, i }) => {
    // The borders are ragged, so not up to the last tile.
    const inside = count(from + 6, (ZONES[i + 1]?.from ?? 256) - 6);
    const others = GROUNDS.filter((other) => other !== ground);
    for (const other of others) expect(inside.get(other) ?? 0).toBe(0);
    const total = [...inside.values()].reduce((sum, n) => sum + n, 0);
    expect((inside.get(ground) ?? 0) / total).toBeGreaterThan(0.6);
  },
);

test('nothing stands around the starting point but the well', () => {
  const allowed = new Set<Tile>([Tile.grass, Tile.cobble, Tile.footprint, Tile.well]);
  expect([...count(0, 13).keys()].filter((tile) => !allowed.has(tile))).toEqual([]);
});

test.each([1, 2, 3])('with seed %i every walkable tile can be reached', (seed) => {
  const planned = planLairs(CENTRE, seed);
  const generated = generateOutlands(seed, planned);
  const reached = reachable(generated, { x: CENTRE, y: CENTRE });
  let walkable = 0;
  let unreachable = 0;
  for (let i = 0; i < reached.length; i++) {
    if (generated.isSolid(i % OUTLANDS_SIZE, Math.floor(i / OUTLANDS_SIZE))) continue;
    walkable++;
    if (!reached[i]) unreachable++;
  }
  expect(unreachable).toBe(0);
  // Nothing blocked a lair, so its floor was not filled in.
  for (const { spawns } of planned)
    for (const { x, y } of spawns)
      expect(reached[Math.floor(y) * OUTLANDS_SIZE + Math.floor(x)]).toBe(1);
  expect(walkable / reached.length).toBeGreaterThan(0.75);
});

test('the farther from the starting point, the stronger and the denser the monsters', () => {
  const distance = ({ x, y }: Vector) => Math.hypot(x - CENTRE, y - CENTRE);
  expect(Math.min(...monsters.map(distance))).toBeGreaterThan(MONSTER_FREE - 1);
  const densities = ZONES.map(({ from, levels, monsters: regular, elite }, i) => {
    // Up to the border of the map, the last zone is a whole ring.
    const to = ZONES[i + 1]?.from ?? CENTRE;
    const inZone = monsters.filter((m) => distance(m) >= from + 1 && distance(m) < to - 1);
    for (const { kind, level } of inZone) {
      expect([...regular, elite]).toContain(kind);
      expect(level).toBeGreaterThanOrEqual(levels.min);
      expect(level).toBeLessThanOrEqual(levels.max);
    }
    expect(new Set(inZone.map(({ kind }) => kind)).size).toBeGreaterThanOrEqual(3);
    return inZone.length / (to ** 2 - Math.max(from, MONSTER_FREE) ** 2);
  });
  expect(densities).toEqual(densities.toSorted((a, b) => a - b));
  expect(monsters.length).toBeGreaterThan(2000);
});

test('no monster lives inside a wall', () => {
  expect(everyone.filter(({ x, y }) => isBlocked(map, x, y))).toEqual([]);
});

test('every zone has its lairs, which do not touch and have only their own monsters', () => {
  for (const { name, levels } of ZONES) {
    const inZone = lairs.filter(({ zone }) => zone === name);
    expect(inZone).toHaveLength(LAIRS[name].count);
    for (const { chest, spawns } of inZone) {
      expect(map.at(chest.x, chest.y)).toBe(Tile.lairChest);
      // The loot appears here.
      for (const dx of [-1, 0, 1]) expect(map.isSolid(chest.x + dx, chest.y + 1)).toBe(false);
      expect(spawns.filter(({ kind }) => kind === LAIRS[name].miniboss)).toHaveLength(1);
      expect(spawns.length).toBeGreaterThanOrEqual(5);
      for (const { level } of spawns) {
        expect(level).toBeGreaterThanOrEqual(levels.min);
        expect(level).toBeLessThanOrEqual(levels.max);
      }
    }
  }
  for (const lair of lairs) {
    const corners = [lair.left, lair.left + lair.width].flatMap((x) =>
      [lair.top, lair.top + lair.height].map((y) => ({ x, y })),
    );
    for (const other of lairs)
      if (other !== lair) expect(corners.some((corner) => isIn(other, corner, 2))).toBe(false);
    expect(monsters.some((monster) => isIn(lair, monster))).toBe(false);
  }
});

test('a hedge closes the map and goes on outside of it', () => {
  for (let i = 0; i < OUTLANDS_SIZE; i++)
    for (const [x, y] of [
      [i, 0],
      [i, OUTLANDS_SIZE - 1],
      [0, i],
      [OUTLANDS_SIZE + 5, i],
    ] as const)
      expect(map.at(x, y)).toBe(Tile.thorns);
  expect(new TileMap(5, 5).at(-1, 2)).toBe(Tile.tree);
});

test('the map does not take long to send', () => {
  const { width, height, tiles } = map;
  const message = encodeServerMessage({
    t: 'entered',
    self: 1,
    class: 'mage',
    location: Location.outlands,
    width,
    height,
    tiles,
  });
  expect(message.length).toBeLessThan(80_000);
});
