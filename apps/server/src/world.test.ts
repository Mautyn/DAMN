import { expect, test } from 'vitest';
import { TICKS_PER_SECOND } from './loop.js';
import { INSTANCE_CAPACITY, limitDirection, VIEW, World } from './world.js';

test('a full instance sends the next player to another copy', () => {
  const world = new World();
  const first = world.join();
  for (let i = 1; i < INSTANCE_CAPACITY; i++) expect(world.join().instance).toBe(first.instance);
  const next = world.join();
  expect(next.instance).not.toBe(first.instance);
  expect(first.instance.near(first.player)).not.toContain(next.player);

  world.leave(first.instance, first.player);
  expect(world.join().instance).toBe(first.instance);
});

test('an empty instance disappears', () => {
  const world = new World();
  const { instance, player } = world.join();
  world.leave(instance, player);
  expect(world.instances.size).toBe(0);
});

test('a player sees only what is near', () => {
  const world = new World();
  const { instance, player } = world.join();
  const { player: other } = world.join();
  Object.assign(player, { x: 32, y: 32 });

  Object.assign(other, { x: 32 + VIEW.x, y: 32 - VIEW.y });
  expect(instance.near(player)).toEqual([player, other]);
  other.x += 0.1;
  expect(instance.near(player)).toEqual([player]);
  Object.assign(other, { x: 32, y: 32 + VIEW.y + 0.1 });
  expect(instance.near(player)).toEqual([player]);
});

test('walking diagonally is not faster', () => {
  const world = new World();
  const { player } = world.join();
  const start = { ...player };
  player.direction = limitDirection(1, 1);
  for (let i = 0; i < TICKS_PER_SECOND; i++) world.tick();
  expect(Math.hypot(player.x - start.x, player.y - start.y)).toBeCloseTo(6);
});

test('nobody leaves the map', () => {
  const world = new World();
  const { instance, player } = world.join();
  player.direction = limitDirection(-1, 1);
  for (let i = 0; i < 60 * TICKS_PER_SECOND; i++) world.tick();
  expect(player).toMatchObject({ x: 0, y: instance.height });
});
