import { Location, Tile, TileMap, type Vector } from '@damn/shared';
import { expect, test } from 'vitest';
import type { WorldMessage } from './connection.js';
import { createExploration, SIGHT } from './exploration.js';

/** Two rooms, 5 tiles high, on both sides of a wall with a door in the middle. */
function enter(location: Location = Location.crypt, wall: Tile = Tile.wall) {
  const map = new TileMap(60, 7);
  map.fill(wall, 0, 0, 60, 7);
  map.fill(Tile.crypt, 1, 1, 9, 5);
  map.fill(Tile.crypt, 11, 1, 48, 5);
  if (wall === Tile.wall) map.fill(Tile.crackedWall, 10, 3);
  const exploration = createExploration();
  const found: Vector[] = [];
  exploration.onFound((tiles) => found.push(...tiles));
  const { width, height, tiles } = map;
  exploration.receive({ t: 'entered', self: 1, class: 'mage', location, width, height, tiles });
  return { exploration, found, map };
}

test('a dungeon is dark but for the room around the player and its walls', () => {
  const { exploration, found } = enter();
  expect(exploration.isKnown(3, 3)).toBe(false);
  exploration.look({ x: 5.5, y: 3.5 });
  for (const [x, y] of [
    [1, 1],
    [9, 5],
    [0, 0],
    [10, 3],
  ] as const)
    expect(exploration.isKnown(x, y)).toBe(true);
  expect(exploration.isKnown(11, 3)).toBe(false);
  expect(found).toHaveLength(11 * 7);
  // Nothing new.
  exploration.look({ x: 5.6, y: 3.6 });
  expect(found).toHaveLength(11 * 7);
});

test('a wall that falls shows what was behind it, as far as the player sees', () => {
  const { exploration, map } = enter();
  const at = { x: 5.5, y: 3.5 };
  exploration.look(at);
  map.fill(Tile.crypt, 10, 3);
  exploration.receive({ t: 'tiles', tiles: [{ x: 10, y: 3, tile: Tile.crypt }] });
  exploration.look(at);
  expect(exploration.isKnown(12, 3)).toBe(true);
  expect(exploration.isKnown(5 + SIGHT, 3)).toBe(true);
  expect(exploration.isKnown(6 + SIGHT, 3)).toBe(false);
});

test('the party explores together, but only in the same place', () => {
  const { exploration } = enter();
  const member = { id: 2, name: 'Ally', y: 3.5 };
  const receive = (members: object[]) =>
    exploration.receive({ t: 'party', members, invitations: [], invited: [] } as unknown as Extract<
      WorldMessage,
      { t: 'party' }
    >);
  receive([{ ...member, x: 50.5, isHere: false }]);
  expect(exploration.isKnown(50, 3)).toBe(false);
  receive([{ ...member, x: 50.5, isHere: true }]);
  expect(exploration.isKnown(50, 3)).toBe(true);
  expect(exploration.isKnown(3, 3)).toBe(false);
});

test('the curse of darkness halves how far the player sees, until the next place', () => {
  const { exploration } = enter();
  exploration.receive({
    t: 'descent',
    depth: 1,
    curses: ['darkness'],
    isCleared: false,
    ways: [],
    reward: [],
  });
  exploration.look({ x: 20.5, y: 3.5 });
  expect(exploration.isKnown(20 + SIGHT / 2, 3)).toBe(true);
  expect(exploration.isKnown(21 + SIGHT / 2, 3)).toBe(false);
  const { exploration: next } = enter();
  next.look({ x: 20.5, y: 3.5 });
  expect(next.isKnown(20 + SIGHT, 3)).toBe(true);
});

test('everywhere else the whole map is known', () => {
  const { exploration, found } = enter(Location.outlands);
  exploration.look({ x: 5.5, y: 3.5 });
  expect(exploration.isKnown(50, 3)).toBe(true);
  expect(found).toEqual([]);
});

test.each([Tile.logWall, Tile.brickWall, Tile.earthWall, Tile.rootWall, Tile.palaceWall])(
  'nobody sees through wall %i',
  (wall) => {
    const { exploration } = enter(Location.barn, wall);
    exploration.look({ x: 5.5, y: 3.5 });
    expect(exploration.isKnown(10, 3)).toBe(true);
    expect(exploration.isKnown(11, 3)).toBe(false);
  },
);
