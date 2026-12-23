import { expect, test } from 'vitest';
import { Tile, TileMap } from './map.js';
import { stride, TICKS_PER_SECOND, walk, type Vector } from './movement.js';

const SPEED = 6;

function walkFor(map: TileMap, from: Vector, x: number, y: number, seconds: number) {
  let position = from;
  for (let i = 0; i < seconds * TICKS_PER_SECOND; i++)
    position = walk(map, position, { x, y }, SPEED);
  return position;
}

test('walking diagonally is not faster', () => {
  const end = walkFor(new TileMap(64, 64), { x: 32, y: 32 }, 1, 1, 1);
  expect(Math.hypot(end.x - 32, end.y - 32)).toBeCloseTo(SPEED);
});

test('a slight direction walks slower', () => {
  const end = walkFor(new TileMap(64, 64), { x: 32, y: 32 }, 0.5, 0, 1);
  expect(end.x - 32).toBeCloseTo(SPEED / 2);
});

test('stops exactly at a wall on every side', () => {
  const room = new TileMap(5, 5);
  const middle = { x: 2.5, y: 2.5 };
  expect(walkFor(room, middle, 1, 0, 2).x).toBeCloseTo(4.7);
  expect(walkFor(room, middle, -1, 0, 2).x).toBeCloseTo(0.3);
  expect(walkFor(room, middle, 0, 1, 2).y).toBeCloseTo(5);
  expect(walkFor(room, middle, 0, -1, 2).y).toBeCloseTo(0.4);
});

test('slides along a wall', () => {
  const end = walkFor(new TileMap(20, 20), { x: 19.7, y: 5 }, 1, 1, 1);
  expect(end.x).toBeCloseTo(19.7);
  expect(end.y).toBeCloseTo(5 + SPEED / Math.SQRT2);
});

test('fits through a gap one tile wide', () => {
  const map = new TileMap(9, 9);
  map.fill(Tile.tree, 0, 4, 9);
  map.fill(Tile.grass, 4, 4);
  expect(walkFor(map, { x: 4.5, y: 8 }, 0, -1, 2).y).toBeCloseTo(0.4);
});

test('no sequence of directions ends up inside a wall or outside the map', () => {
  const map = new TileMap(12, 12);
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 30; i++)
    map.fill(Tile.tree, Math.floor(random() * 12), Math.floor(random() * 12));
  map.fill(Tile.grass, 5, 5, 2, 2);

  let position: Vector = { x: 6, y: 6 };
  for (let i = 0; i < 20_000; i++) {
    const direction = { x: random() * 2 - 1, y: random() * 2 - 1 };
    for (let j = 0; j < 5; j++) {
      position = walk(map, position, direction, SPEED);
      for (const dx of [-0.29, 0.29])
        for (const dy of [-0.39, -0.01])
          expect(map.isSolid(Math.floor(position.x + dx), Math.floor(position.y + dy))).toBe(false);
    }
  }
});

test.each([Tile.reeds, Tile.mushrooms])('walks through the low plant %i', (plant) => {
  const map = new TileMap(9, 9);
  map.fill(plant, 0, 4, 9);
  expect(walkFor(map, { x: 4.5, y: 2.5 }, 0, 1, 1).y).toBeCloseTo(2.5 + SPEED);
});

test('a player walks half as fast again on a road, and a monster does not', () => {
  const map = new TileMap(64, 9);
  map.fill(Tile.road, 0, 4, 64);
  const right = { x: 1, y: 0 };
  let onRoad: Vector = { x: 5, y: 4.5 };
  let beside: Vector = { x: 5, y: 2.5 };
  for (let i = 0; i < TICKS_PER_SECOND; i++) {
    onRoad = stride(map, onRoad, right, SPEED);
    beside = stride(map, beside, right, SPEED);
  }
  expect(onRoad.x).toBeCloseTo(5 + 1.5 * SPEED);
  expect(beside.x).toBeCloseTo(5 + SPEED);
  expect(walkFor(map, { x: 5, y: 4.5 }, 1, 0, 1).x).toBeCloseTo(5 + SPEED);
});

test('nobody jumps over a wall from a road, however fast', () => {
  const map = new TileMap(20, 9);
  map.fill(Tile.road, 0, 0, 20, 9);
  map.fill(Tile.tree, 10, 0, 1, 9);
  let at: Vector = { x: 5, y: 4.5 };
  for (let i = 0; i < 40; i++) at = stride(map, at, { x: 1, y: 0 }, 19);
  expect(at.x).toBeCloseTo(9.7);
});
