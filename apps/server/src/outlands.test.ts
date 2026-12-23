import {
  encodeServerMessage,
  isBlocked,
  levelsIn,
  Location,
  MONSTER_FREE,
  MONSTERS,
  neighboursOf,
  Tile,
  TileMap,
  zoneAt,
  ZONES,
  type Vector,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { isIn, LAIRS, planLairs } from './lairs.js';
import { createOutlands, generateOutlands, OUTLANDS_SIZE, reachable } from './outlands.js';
import { planRoads } from './roads.js';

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
    const inside = count(from + 11, (ZONES[i + 1]?.from ?? CENTRE) - 11);
    const others = GROUNDS.filter((other) => other !== ground);
    for (const other of others) expect(inside.get(other) ?? 0).toBe(0);
    const total = [...inside.values()].reduce((sum, n) => sum + n, 0);
    expect((inside.get(ground) ?? 0) / total).toBeGreaterThan(0.6);
  },
);

test('nothing stands around the starting point but the well', () => {
  const allowed = new Set<Tile>([Tile.grass, Tile.cobble, Tile.road, Tile.footprint, Tile.well]);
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

/** How many tiles between two distances from the starting point a monster could live on. */
function groundIn(from: number, to: number) {
  let tiles = 0;
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      const distance = Math.hypot(x + 0.5 - CENTRE, y + 0.5 - CENTRE);
      if (distance < from || distance >= to || map.isSolid(x, y)) continue;
      if (!lairs.some((lair) => isIn(lair, { x, y }, 3))) tiles++;
    }
  return tiles;
}

test('the farther from the starting point, the stronger the monsters, and the denser up to the mighty', () => {
  const distance = ({ x, y }: Vector) => Math.hypot(x - CENTRE, y - CENTRE);
  expect(Math.min(...monsters.map(distance))).toBeGreaterThan(MONSTER_FREE - 1);
  const densities = ZONES.map((zone, i) => {
    const { from, monsters: regular, elite, mighty } = zone;
    const levels = levelsIn(zone);
    // Up to the border of the map, the last zone is a whole ring.
    const to = ZONES[i + 1]?.from ?? CENTRE;
    const inZone = monsters.filter((m) => distance(m) >= from + 1 && distance(m) < to - 1);
    for (const { kind, level, group: number } of inZone) {
      // A minion can live just across the border, so groups have their own test.
      if (number !== undefined) continue;
      const residents = mighty.length > 0 ? mighty : [...regular, ...neighboursOf(zone)];
      expect([...residents, elite]).toContain(kind);
      expect(level).toBeGreaterThanOrEqual(levels.min);
      expect(level).toBeLessThanOrEqual(levels.max);
    }
    expect(new Set(inZone.map(({ kind }) => kind)).size).toBeGreaterThanOrEqual(3);
    // A group takes the place of one monster.
    const homes = inZone.filter(({ kind }) => MONSTERS[kind].rank !== 'minion').length;
    return homes / groundIn(Math.max(from, MONSTER_FREE), to);
  });
  const crowded = densities.filter((_, i) => ZONES[i]?.mighty.length === 0);
  expect(crowded).toEqual(crowded.toSorted((a, b) => a - b));
  // The mighty have far more room than anybody else.
  expect(densities.at(-1)).toBeLessThan((crowded[0] ?? 0) * 0.8);
  expect(monsters.length).toBeGreaterThan(5000);
});

test('different monsters of different levels live side by side', () => {
  const near = (x: number, y: number) =>
    monsters.filter((m) => m.group === undefined && Math.hypot(m.x - x, m.y - y) < 30);
  const around = [
    near(CENTRE + 140, CENTRE),
    near(CENTRE, CENTRE - 240),
    near(CENTRE - 360, CENTRE),
  ];
  for (const some of around) {
    const levels = some.map(({ level }) => level);
    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThanOrEqual(5);
    expect(new Set(some.map(({ kind }) => kind)).size).toBeGreaterThanOrEqual(5);
  }
  // But nothing from another zone waits for new characters.
  const first = monsters.filter(({ x, y }) => Math.hypot(x - CENTRE, y - CENTRE) < 39);
  for (const { kind, level } of first) {
    expect([...ZONES[0].monsters, ZONES[0].elite]).toContain(kind);
    expect(level).toBeLessThanOrEqual(3);
  }
});

test('groups of one leader and a few minions live close together in every zone but the hardest', () => {
  const leaders = monsters.filter(({ kind }) => MONSTERS[kind].rank === 'leader');
  expect(new Set(leaders.map(({ group }) => group)).size).toBe(leaders.length);
  expect(leaders.length).toBeGreaterThan(100);
  for (const leader of leaders) {
    // The zone goes by the middle of the tile.
    const { group } = zoneAt(Math.hypot(leader.x - CENTRE, leader.y - 0.2 - CENTRE));
    if (!group) throw new Error('A group among the mighty');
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
  expect(kinds).toEqual(new Set(ZONES.flatMap(({ group }) => group?.leader ?? [])));
});

test('in the hardest zone only strong monsters live, each on its own', () => {
  const [hardest] = ZONES.slice(-1);
  const inside = monsters.filter(
    ({ x, y }) => Math.hypot(x - CENTRE, y - 0.2 - CENTRE) >= (hardest?.from ?? Infinity),
  );
  // A minion can live just across the border.
  const alone = inside.filter(({ group }) => group === undefined);
  expect(alone.length).toBeGreaterThan(1000);
  expect(new Set(alone.map(({ kind }) => MONSTERS[kind].rank))).toEqual(
    new Set(['mighty', 'elite']),
  );
  expect(inside.length - alone.length).toBeLessThan(10);
  // As far apart as they can see.
  const crowded = alone.filter((one) =>
    alone.some((other) => other !== one && Math.hypot(one.x - other.x, one.y - other.y) < 8.99),
  );
  expect(crowded).toEqual([]);
});

test('no monster lives inside a wall', () => {
  expect(everyone.filter(({ x, y }) => isBlocked(map, x, y))).toEqual([]);
});

test('every zone has its lairs, which do not touch and have only their own monsters', () => {
  for (const zone of ZONES) {
    const { name } = zone;
    const levels = levelsIn(zone);
    const inZone = lairs.filter((lair) => lair.zone === name);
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

test('eight roads lead from the starting point to the farthest zone, clear of lairs and monsters', () => {
  const roads = planRoads(CENTRE, 25, lairs);
  expect(roads).toHaveLength(8);
  const farthest = ZONES.at(-1)?.from ?? 0;
  for (const road of roads) {
    // Without a gap from one end to the other, wide enough to stay on it.
    for (const { x, y } of road.filter((at) => Math.hypot(at.x - CENTRE, at.y - CENTRE) > 14))
      for (const [dx, dy] of [
        [0, 0],
        [2, 0],
        [-2, 0],
        [0, 2],
        [0, -2],
      ] as const)
        expect(map.at(Math.floor(x) + dx, Math.floor(y) + dy)).toBe(Tile.road);
    const end = road.at(-1) as Vector;
    expect(Math.hypot(end.x - CENTRE, end.y - CENTRE)).toBeGreaterThan(farthest + 50);
    expect(lairs.some((lair) => road.some((at) => isIn(lair, at, 8)))).toBe(false);
  }
  const waiting = monsters.filter(
    ({ x, y, group }) => group === undefined && map.at(Math.floor(x), Math.floor(y)) === Tile.road,
  );
  expect(waiting).toEqual([]);
});

test('new players meet weak monsters before the guards of a lair', () => {
  const away = ({ x, y }: Vector) => Math.hypot(x - CENTRE, y - CENTRE);
  const first = monsters.filter((monster) => away(monster) < 39);
  expect(new Set(first.map(({ kind }) => MONSTERS[kind].rank))).toEqual(new Set(['regular']));
  const guards = lairs.flatMap(({ spawns }) => spawns);
  expect(Math.min(...guards.map(away))).toBeGreaterThan(Math.min(...monsters.map(away)) + 8);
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
  expect(message.length).toBeLessThan(300_000);
});
