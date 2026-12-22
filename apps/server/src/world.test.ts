import { PLAYER_SPEED, TICKS_PER_SECOND } from '@damn/shared';
import { expect, test } from 'vitest';
import {
  INSTANCE_CAPACITY,
  MAX_QUEUED_STEPS,
  MAX_SAVED_STEPS,
  VIEW,
  World,
  type Player,
} from './world.js';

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

const right = { x: 1, y: 0 };
const STEP = PLAYER_SPEED / TICKS_PER_SECOND;

/** Runs ticks and returns how far to the right the player got in each of them, in steps. */
function progress(world: World, player: Player, ticks: number, beforeTick?: (i: number) => void) {
  return Array.from({ length: ticks }, (_, i) => {
    const { x } = player;
    beforeTick?.(i);
    world.tick();
    return Math.round((player.x - x) / STEP);
  });
}

test('steps arriving unevenly become even movement', () => {
  const world = new World();
  const { instance, player } = world.join();
  const arrivals = [1, 0, 2, 0, 2, 1, 1, 0, 2, 1];
  const taken = progress(world, player, arrivals.length, (i) => {
    for (let n = 0; n < (arrivals[i] ?? 0); n++) instance.queueStep(player, right);
  });
  expect(taken).toEqual([1, 0, 1, 1, 1, 1, 1, 1, 1, 1]);
});

test('catches up after a network hiccup and acknowledges every step', () => {
  const world = new World();
  const { instance, player } = world.join();
  progress(world, player, 20);
  for (let i = 0; i < 4; i++) instance.queueStep(player, right);
  expect(progress(world, player, 3)).toEqual([3, 1, 0]);
  expect(instance.snapshot(player)).toMatchObject({ steps: 4, x: player.x });
});

test('a client that sends more steps than time allows does not walk faster', () => {
  const world = new World();
  const { instance, player } = world.join();
  let sent = 0;
  const taken = progress(world, player, 40, () => {
    for (let i = 0; i < 50; i++, sent++) instance.queueStep(player, right);
  });
  const total = taken.reduce((sum, steps) => sum + steps, 0);
  expect(total).toBeLessThanOrEqual(40);
  expect(player.queue.length).toBeLessThanOrEqual(MAX_QUEUED_STEPS);
  expect(player.steps).toBe(sent - player.queue.length);
});

test('time saved while standing allows only a short jump', () => {
  const world = new World();
  const { instance, player } = world.join();
  progress(world, player, 1000);
  for (let i = 0; i < 100; i++) instance.queueStep(player, right);
  expect(progress(world, player, 3)).toEqual([MAX_SAVED_STEPS, 1, 1]);
});

test('the well stops a player, however many steps are sent', () => {
  const world = new World();
  const { instance, player } = world.join();
  Object.assign(player, { x: 32.5, y: 36 });
  for (let i = 0; i < 100; i++) {
    for (let j = 0; j < 20; j++) instance.queueStep(player, { x: 0, y: 1 });
    world.tick();
  }
  expect(player.y).toBeCloseTo(37);
});
