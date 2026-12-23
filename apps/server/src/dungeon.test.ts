import { DUNGEONS, isBlocked, Location, type DungeonLocation, type Vector } from '@damn/shared';
import { expect, test } from 'vitest';
import { generateDungeon } from './dungeon.js';
import { reachable } from './outlands.js';
import {
  CAVE_ARENA,
  CRYPT_ARENA,
  ENTRANCE,
  FIELD_ARENA,
  MAX_ROOM,
  NEST_ARENA,
  OPEN_ARENA,
  ROOMS,
  SPRING_ARENA,
  WELL_ARENA,
} from './rooms.js';

const LAYOUTS = 1000;
const LOCATIONS = Object.keys(DUNGEONS).map((id) => Number(id) as DungeonLocation);

const distance = (a: Vector, b: Vector) => Math.hypot(a.x - b.x, a.y - b.y);

test.each(LOCATIONS)(
  `in ${LAYOUTS} layouts of dungeon %i everything can be reached, above all the boss`,
  (location) => {
    // Counted instead of an `expect` for every tile, which would take minutes.
    const problems: string[] = [];
    for (let seed = 0; seed < LAYOUTS; seed++) {
      const { map, start, monsters, arena } = generateDungeon(location, seed);
      const reached = reachable(map, start);
      const canReach = ({ x, y }: Vector) => reached[Math.floor(y) * map.width + Math.floor(x)];
      const bosses = monsters.filter(({ isBoss }) => isBoss);
      if (bosses.length !== 1) problems.push(`${seed}: ${bosses.length} bosses`);
      if (arena.door.length !== 3) problems.push(`${seed}: ${arena.door.length} tiles of door`);
      if (!bosses.every(canReach)) problems.push(`${seed}: no way to the boss`);
      if (!monsters.every(canReach)) problems.push(`${seed}: no way to a monster`);
      if (monsters.some(({ x, y }) => isBlocked(map, x, y))) problems.push(`${seed}: walled in`);
      if (monsters.some((monster) => distance(monster, start) < 9))
        problems.push(`${seed}: a monster at the entrance`);
      // Players appear up to a tile away from the starting point.
      for (const [dx, dy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as const)
        if (isBlocked(map, start.x + dx, start.y + dy)) problems.push(`${seed}: blocked entrance`);
      for (let i = 0; i < reached.length; i++)
        if (!reached[i] && !map.isSolid(i % map.width, Math.floor(i / map.width))) {
          problems.push(`${seed}: unreachable floor`);
          break;
        }
    }
    expect(problems).toEqual([]);
  },
);

test('the monsters are of the level and the kinds of the dungeon', () => {
  for (const location of LOCATIONS) {
    const { monsters } = generateDungeon(location, 1);
    expect(new Set(monsters.map(({ level }) => level))).toEqual(
      new Set([DUNGEONS[location].level]),
    );
    expect(monsters.find(({ isBoss }) => isBoss)?.kind).toBe(DUNGEONS[location].boss);
    const others = monsters.filter(({ isBoss }) => !isBoss);
    const { monsters: regular, elite } = DUNGEONS[location];
    // At least one elite waits in a side room.
    expect(new Set(others.map(({ kind }) => kind))).toEqual(new Set([...regular, elite]));
    expect(others.length).toBeGreaterThan(10);
  }
});

test('the same seed gives the same dungeon and another seed another one', () => {
  const [a, b, c] = [1, 1, 2].map((seed) => generateDungeon(Location.crypt, seed));
  expect(a).toEqual(b);
  expect(a?.map.tiles).not.toEqual(c?.map.tiles);
});

test('every prepared room is a rectangle with odd sides that fits in its cell', () => {
  const arenas = [
    CRYPT_ARENA,
    NEST_ARENA,
    WELL_ARENA,
    FIELD_ARENA,
    CAVE_ARENA,
    OPEN_ARENA,
    SPRING_ARENA,
  ];
  for (const drawing of [ENTRANCE, ...arenas, ...ROOMS]) {
    const width = drawing[0]?.length ?? 0;
    expect(drawing.every((row) => row.length === width)).toBe(true);
    expect([width % 2, drawing.length % 2]).toEqual([1, 1]);
    expect(width).toBeLessThanOrEqual(MAX_ROOM.width);
    expect(drawing.length).toBeLessThanOrEqual(MAX_ROOM.height);
  }
});
