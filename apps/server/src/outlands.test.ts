import {
  encodeServerMessage,
  isBlocked,
  Location,
  MONSTER_FREE,
  MONSTERS,
  Tile,
  TileMap,
  zoneAt,
  ZONES,
  type Vector,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { createOutlands, generateOutlands, OUTLANDS_SIZE, reachable } from './outlands.js';

const CENTRE = OUTLANDS_SIZE / 2;
const { map, monsters } = createOutlands();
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
  const generated = generateOutlands(seed);
  const reached = reachable(generated, { x: CENTRE, y: CENTRE });
  let walkable = 0;
  let unreachable = 0;
  for (let i = 0; i < reached.length; i++) {
    if (generated.isSolid(i % OUTLANDS_SIZE, Math.floor(i / OUTLANDS_SIZE))) continue;
    walkable++;
    if (!reached[i]) unreachable++;
  }
  expect(unreachable).toBe(0);
  expect(walkable / reached.length).toBeGreaterThan(0.75);
});

test('the farther from the starting point, the stronger and the denser the monsters', () => {
  const distance = ({ x, y }: Vector) => Math.hypot(x - CENTRE, y - CENTRE);
  expect(Math.min(...monsters.map(distance))).toBeGreaterThan(MONSTER_FREE - 1);
  const densities = ZONES.map(({ from, levels, monsters: regular, elite }, i) => {
    // Up to the border of the map, the last zone is a whole ring.
    const to = ZONES[i + 1]?.from ?? CENTRE;
    const inZone = monsters.filter((m) => distance(m) >= from + 1 && distance(m) < to - 1);
    for (const { kind, level, group: number } of inZone) {
      // A minion can live just across the border, so groups have their own test.
      if (number !== undefined) continue;
      expect([...regular, elite]).toContain(kind);
      expect(level).toBeGreaterThanOrEqual(levels.min);
      expect(level).toBeLessThanOrEqual(levels.max);
    }
    expect(new Set(inZone.map(({ kind }) => kind)).size).toBeGreaterThanOrEqual(3);
    // A group takes the place of one monster.
    const homes = inZone.filter(({ kind }) => MONSTERS[kind].rank !== 'minion').length;
    return homes / (to ** 2 - Math.max(from, MONSTER_FREE) ** 2);
  });
  expect(densities).toEqual(densities.toSorted((a, b) => a - b));
  expect(monsters.length).toBeGreaterThan(2000);
});

test('groups of one leader and a few minions live close together in every zone', () => {
  const leaders = monsters.filter(({ kind }) => MONSTERS[kind].rank === 'leader');
  expect(new Set(leaders.map(({ group }) => group)).size).toBe(leaders.length);
  expect(leaders.length).toBeGreaterThan(100);
  for (const leader of leaders) {
    // The zone goes by the middle of the tile.
    const { group } = zoneAt(Math.hypot(leader.x - CENTRE, leader.y - 0.2 - CENTRE));
    expect(leader.kind).toBe(group.leader);
    const minions = monsters.filter((m) => m !== leader && m.group === leader.group);
    expect(minions.length).toBeGreaterThanOrEqual(3);
    expect(minions.length).toBeLessThanOrEqual(5);
    for (const minion of minions) {
      expect(minion).toMatchObject({ kind: group.minion, level: leader.level });
      expect(Math.hypot(minion.x - leader.x, minion.y - leader.y)).toBeLessThan(2.5);
    }
  }
  const kinds = new Set(leaders.map(({ kind }) => kind));
  expect(kinds).toEqual(new Set(ZONES.map(({ group }) => group.leader)));
});

test('no monster lives inside a wall', () => {
  expect(monsters.filter(({ x, y }) => isBlocked(map, x, y))).toEqual([]);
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
