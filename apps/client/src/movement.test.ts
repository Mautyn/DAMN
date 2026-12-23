import {
  newProgress,
  statsOf,
  TICKS_PER_SECOND,
  Tile,
  type Snapshot,
  type TileMap,
  type Vector,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { World } from '../../server/src/world.js';
import { createInterpolation } from './interpolation.js';
import { createPrediction } from './prediction.js';

const FRAME = 1 / 60;
const { speed: SPEED } = statsOf('warrior', 1);

/** Delivers messages in order after a delay in seconds, like a WebSocket. */
function createLink<T>(delay: () => number, deliver: (message: T) => void) {
  const queue: { at: number; message: T }[] = [];
  return {
    send: (now: number, message: T) =>
      queue.push({ at: Math.max(now + delay(), queue.at(-1)?.at ?? 0), message }),
    update(now: number) {
      while (queue[0] && queue[0].at <= now) deliver((queue.shift() as { message: T }).message);
    },
  };
}

/** A walker and a watcher on a real server world, behind a simulated network. */
function simulate(
  seconds: number,
  input: (time: number) => Vector,
  delay: () => number,
  prepare: (map: TileMap) => void = () => {},
) {
  const world = new World();
  const { instance, player } = world.join(newProgress(), 'warrior');
  const { player: watcher } = world.join(newProgress(), 'warrior');
  // An open field with trees on the left and at the top.
  instance.monsters.clear();
  instance.map.tiles.fill(Tile.grass);
  instance.map.fill(Tile.tree, 16, 20, 1, 27);
  instance.map.fill(Tile.tree, 16, 20, 32);
  prepare(instance.map);
  Object.assign(player, { x: 20, y: 30 });
  Object.assign(watcher, { x: 32, y: 32 });

  const prediction = createPrediction(instance.map, instance.snapshot(player), () => SPEED);
  const interpolation = createInterpolation();
  const toServer = createLink<Vector>(delay, (step) => instance.queueStep(player, step));
  const toWalker = createLink<Snapshot>(delay, prediction.receive);
  const toWatcher = createLink<Snapshot>(delay, interpolation.receive);

  const own: Vector[] = [];
  const seen: Vector[] = [];
  let ticks = 0;
  for (let frame = 0; frame < seconds * 60; frame++) {
    const now = frame * FRAME;
    toServer.update(now);
    // The server's clock is not aligned with the client's frames.
    for (; (ticks + 0.37) / TICKS_PER_SECOND <= now; ticks++) {
      world.tick();
      // Copied, because entities in a snapshot are the live players.
      toWalker.send(now, structuredClone(instance.snapshot(player)));
      toWatcher.send(now, structuredClone(instance.snapshot(watcher)));
    }
    toWalker.update(now);
    toWatcher.update(now);
    own.push(prediction.update(FRAME, input(now), (step) => toServer.send(now, step)));
    const other = interpolation.update(FRAME).find(({ id }) => id === player.id);
    if (other) seen.push({ x: other.x, y: other.y });
  }
  return { own, seen, player };
}

/** Distances between consecutive frames, relative to walking at full speed. */
function speeds(path: Vector[]) {
  let last = path[0];
  return path.slice(1).map((position) => {
    const distance = last ? Math.hypot(position.x - last.x, position.y - last.y) : NaN;
    last = position;
    return distance / (SPEED * FRAME);
  });
}

/** 100 ms round trip, with up to 15 ms of jitter each way. */
function unevenLatency() {
  let seed = 7;
  return () => 0.05 + (((seed = (seed * 16807) % 2147483647) % 1000) / 1000) * 0.015;
}

test('own movement at 100 ms latency starts at once and is perfectly even', () => {
  const { own } = simulate(3, () => ({ x: 1, y: 0 }), unevenLatency());
  for (const speed of speeds(own)) expect(speed).toBeCloseTo(1, 5);
});

test('own movement needs no correction on the way onto a road and along it', () => {
  const { own, player } = simulate(
    3,
    (time) => ({ x: time < 2 ? 1 : 0, y: 0 }),
    unevenLatency(),
    (map) => map.fill(Tile.road, 24, 28, 40, 5),
  );
  const seen = speeds(own.slice(0, 115));
  for (const speed of seen.slice(0, 30)) expect(speed).toBeCloseTo(1, 5);
  for (const speed of seen.slice(-50)) expect(speed).toBeCloseTo(1.5, 5);
  expect(own.at(-1)).toEqual({ x: player.x, y: player.y });
});

test('others see even movement at 100 ms latency', () => {
  const { seen } = simulate(4, () => ({ x: 1, y: 0 }), unevenLatency());
  // The first second includes the start itself.
  for (const speed of speeds(seen).slice(60)) {
    expect(speed).toBeGreaterThan(0.7);
    expect(speed).toBeLessThan(1.3);
  }
});

test('the prediction never needs a correction, also when turning and hitting trees', () => {
  const turns = [
    { x: -1, y: -1 },
    { x: 1, y: 0 },
    { x: -1, y: 1 },
    { x: 0, y: 0 },
    { x: -1, y: 0 },
    { x: 1, y: -1 },
    { x: 0, y: 0 },
  ];
  const { own, seen, player } = simulate(
    turns.length * 1.3,
    (time) => turns[Math.floor(time / 1.3)] ?? { x: 0, y: 0 },
    unevenLatency(),
  );
  expect(Math.max(...speeds(own))).toBeLessThan(1.001);
  expect(own.at(-1)).toEqual({ x: player.x, y: player.y });
  expect(seen.at(-1)?.x).toBeCloseTo(player.x, 1);
  expect(seen.at(-1)?.y).toBeCloseTo(player.y, 1);
});

test('a disagreement with the server is corrected gradually', () => {
  const world = new World();
  const { instance, player } = world.join(newProgress(), 'warrior');
  const start = structuredClone(instance.snapshot(player));
  const prediction = createPrediction(instance.map, start, () => SPEED);
  const path = [prediction.update(FRAME, { x: 0, y: 0 }, () => {})];
  prediction.receive({ ...start, x: start.x + 1 });
  for (let i = 0; i < 60; i++) path.push(prediction.update(FRAME, { x: 0, y: 0 }, () => {}));
  expect(path[1]?.x).toBeLessThan(start.x + 0.2);
  expect(path.at(-1)?.x).toBeCloseTo(start.x + 1, 3);
});

test('without a connection the player stops instead of wandering off', () => {
  const world = new World();
  const { instance, player } = world.join(newProgress(), 'warrior');
  const prediction = createPrediction(instance.map, instance.snapshot(player), () => SPEED);
  let sent = 0;
  for (let i = 0; i < 600; i++) prediction.update(FRAME, { x: 1, y: 0 }, () => sent++);
  expect(sent).toBe(40);
});
