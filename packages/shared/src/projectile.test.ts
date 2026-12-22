import { expect, test } from 'vitest';
import { Tile, TileMap } from './map.js';
import { Flight, isInSight, middleOf, volley, type Shot } from './projectile.js';
import { WEAPONS } from './weapon.js';

const RIGHT = 0;
const DOWN = Math.PI / 2;
const LEFT = Math.PI;
const UP = -Math.PI / 2;

const shot: Shot = {
  look: 0,
  x: 10.5,
  y: 10.5,
  angle: RIGHT,
  speed: 10,
  range: 5,
  piercing: true,
  hostile: false,
};

test('a volley spreads evenly around the aim and starts at the shooter', () => {
  const weapon = { ...WEAPONS.welldigger, projectiles: 3, spread: 0.2 };
  const shooter = { x: 4, y: 5 };
  const shots = volley(weapon, shooter, 1);
  expect(shots.map(({ angle }) => angle)).toEqual([0.8, 1, 1.2]);
  for (const { x, y } of shots) expect({ x, y }).toEqual(middleOf(shooter));
  expect(volley({ ...weapon, projectiles: 2 }, shooter, 1).map(({ angle }) => angle)).toEqual([
    0.9, 1.1,
  ]);
});

test('a flight ends at the end of the range', () => {
  const flight = new Flight(new TileMap(20, 20), shot);
  expect(flight.length).toBe(5);
  expect(flight.at(5)).toEqual({ x: 15.5, y: 10.5 });
});

test.each([
  ['right', RIGHT],
  ['down', DOWN],
  ['left', LEFT],
  ['up', UP],
])('a flight ends at a wall: %s', (_name, angle) => {
  const map = new TileMap(20, 20);
  map.fill(Tile.tree, 8, 8, 5, 5);
  map.fill(Tile.grass, 9, 9, 3, 3);
  expect(new Flight(map, { ...shot, angle }).length).toBeCloseTo(1.5);
});

test('no flight ever enters a wall or leaves the map', () => {
  const map = new TileMap(12, 12);
  for (const [x, y] of [
    [3, 3],
    [8, 4],
    [5, 9],
    [2, 7],
    [9, 8],
  ] as const)
    map.fill(Tile.tree, x, y);
  for (let angle = -4; angle < 4; angle += 0.01) {
    const flight = new Flight(map, { ...shot, x: 6.3, y: 5.6, angle, range: 30 });
    expect(flight.length).toBeLessThan(10);
    for (let distance = 0; distance < flight.length - 0.001; distance += 0.05) {
      const { x, y } = flight.at(distance);
      expect(map.isSolid(Math.floor(x), Math.floor(y))).toBe(false);
    }
  }
});

test('hits only what the checked part of the flight passes', () => {
  const flight = new Flight(new TileMap(20, 20), shot);
  // The middle of this target lies exactly on the line of flight.
  const target = { x: 13, y: 10.7 };
  expect(flight.hit(target, 0, 5)).toBeCloseTo(2);
  expect(flight.hit(target, 0, 1.9)).toBeNull();
  expect(flight.hit(target, 3.1, 5)).toBeNull();
  expect(flight.hit({ ...target, y: 11.1 }, 0, 5)).not.toBeNull();
  expect(flight.hit({ ...target, y: 11.3 }, 0, 5)).toBeNull();
  // Behind the shooter.
  expect(flight.hit({ ...target, x: 9 }, 0, 5)).toBeNull();
});

test('only a wall between two characters blocks the sight', () => {
  const map = new TileMap(20, 20);
  map.fill(Tile.tree, 8, 5);
  const from = { x: 5.5, y: 5.7 };
  expect(isInSight(map, from, from)).toBe(true);
  expect(isInSight(map, from, { x: 7.5, y: 5.7 })).toBe(true);
  expect(isInSight(map, from, { x: 10.5, y: 5.7 })).toBe(false);
  expect(isInSight(map, from, { x: 10.5, y: 9.7 })).toBe(true);
});
