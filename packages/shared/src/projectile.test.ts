import { expect, test } from 'vitest';
import { Tile, TileMap } from './map.js';
import {
  COURSES,
  Flight,
  HIT_RADIUS,
  isInSight,
  middleOf,
  Motion,
  volley,
  type Shot,
} from './projectile.js';
import { WEAPONS } from './weapon.js';

const RIGHT = 0;
const DOWN = Math.PI / 2;
const LEFT = Math.PI;
const UP = -Math.PI / 2;

const shot: Shot = {
  look: 0,
  motion: 0,
  mirrored: false,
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

const MOTIONS = Object.entries(Motion);

test.each(MOTIONS)('no flight ever enters a wall or leaves the map: %s', (_name, motion) => {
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
    const flight = new Flight(map, { ...shot, x: 6.3, y: 5.6, angle, motion, range: 30 });
    expect(flight.length).toBeLessThan(flight.shot.range);
    for (let distance = 0; distance < flight.length - 0.001; distance += 0.05) {
      const { x, y } = flight.at(distance);
      expect(map.isSolid(Math.floor(x), Math.floor(y))).toBe(false);
    }
  }
});

test.each(MOTIONS)('starts at the shooter and flies smoothly: %s', (_name, motion) => {
  const flight = new Flight(new TileMap(40, 40), { ...shot, x: 20, y: 20, motion });
  const seconds = flight.length / shot.speed;
  expect(flight.at(0)).toEqual({ x: 20, y: 20 });
  expect(flight.hitsWall).toBe(false);
  expect(flight.distanceAfter(seconds)).toBeCloseTo(flight.length);
  for (let time = 0, last = 0; time < seconds; time += 0.01) {
    const distance = flight.distanceAfter(time);
    expect(distance).toBeGreaterThanOrEqual(last);
    const from = flight.at(last);
    const to = flight.at(distance);
    expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeLessThan(0.4);
    // Never farther than its range says, apart from the swing.
    const width = COURSES[motion].swing?.width ?? 0;
    expect(Math.hypot(to.x - 20, to.y - 20)).toBeLessThanOrEqual(shot.range + width);
    last = distance;
  }
});

test.each(MOTIONS)('hits whoever stands on its course: %s', (_name, motion) => {
  const flight = new Flight(new TileMap(40, 40), { ...shot, x: 20, y: 20, motion });
  for (let distance = 0.5; distance < flight.length; distance += 0.5) {
    const { x, y } = flight.at(distance);
    const hit = flight.hit({ x, y: y + 0.2 }, distance - 0.4, distance) ?? NaN;
    expect(hit).toBeGreaterThanOrEqual(distance - 0.4);
    expect(hit).toBeLessThan(distance);
    const edge = flight.at(hit);
    expect(Math.hypot(edge.x - x, edge.y - y)).toBeLessThanOrEqual(HIT_RADIUS + 0.001);
  }
});

test('one that returns comes back to where it started', () => {
  const flight = new Flight(new TileMap(20, 20), { ...shot, motion: Motion.boomerang });
  expect(flight.length).toBe(10);
  expect(flight.at(5).x).toBeCloseTo(15.5);
  expect(flight.at(10).x).toBeCloseTo(10.5);
  expect(Math.cos(flight.heading(1))).toBeCloseTo(1);
  expect(Math.cos(flight.heading(9))).toBeCloseTo(-1);
});

test('every other projectile of an alternating volley flies as in a mirror', () => {
  const weapon = { ...WEAPONS.mage, motion: Motion.snake, projectiles: 2, spread: 0 };
  const [one, other] = volley(weapon, { x: 10, y: 10.2 }, RIGHT).map(
    (fired) => new Flight(new TileMap(30, 20), fired),
  );
  for (let distance = 0; distance < 8; distance += 0.3) {
    const a = one?.at(distance);
    const b = other?.at(distance);
    expect(a?.x).toBeCloseTo(b?.x ?? NaN);
    expect((a?.y ?? NaN) - 10).toBeCloseTo(10 - (b?.y ?? NaN));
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
