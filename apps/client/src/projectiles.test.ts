import {
  newProgress,
  Kind,
  TICKS_PER_SECOND,
  Tile,
  TileMap,
  volley,
  WEAPONS,
  type Shot,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { shotsPerTick } from '../../server/src/combat.js';
import { World } from '../../server/src/world.js';
import { createInterpolation } from './interpolation.js';
import { createProjectiles, createTrigger, type Impact } from './projectiles.js';

const FRAME = 1 / 60;
const shot: Shot = {
  look: 0,
  motion: 0,
  mirrored: false,
  x: 5,
  y: 5,
  angle: 0,
  speed: 12,
  range: 6,
  piercing: false,
  hostile: false,
};

test('holding the button fires at the rate of the weapon, whatever the frame rate', () => {
  for (const frame of [1 / 30, 1 / 60, 1 / 144]) {
    const trigger = createTrigger();
    let shots = 0;
    for (let time = 0; time < 9.9; time += frame) shots += Number(trigger(frame, true, 2.2));
    expect(shots).toBe(22);
  }
});

test('clicking quickly does not fire faster, and a pause saves no shots', () => {
  const trigger = createTrigger();
  expect(trigger(FRAME, true, 1)).toBe(true);
  expect(trigger(FRAME, false, 1)).toBe(false);
  expect(trigger(FRAME, true, 1)).toBe(false);
  expect(trigger(60, true, 1)).toBe(true);
  expect(trigger(0.5, true, 1)).toBe(false);
});

test('the shots of one shooter can be taken away', () => {
  const projectiles = createProjectiles(new TileMap(20, 20));
  projectiles.add(shot, 0, 7);
  const kept = [projectiles.add(shot, 0, 8), projectiles.add(shot)];
  projectiles.removeOf(7);
  expect(projectiles.update(FRAME, []).map(({ flight }) => flight)).toEqual(kept);
});

test('the server fires every shot of a client that holds the button', () => {
  const world = new World();
  const { instance, player } = world.join(newProgress(), 'warrior');
  const watcher = { ...player, showsProjectiles: true };
  player.weapon = { ...WEAPONS.warrior, rate: 2.2 };
  const trigger = createTrigger();
  const rate = shotsPerTick(player) * TICKS_PER_SECOND;
  // Shots arrive with up to 40 ms of jitter.
  const arrivals: number[] = [];
  let sent = 0;
  let fired = 0;
  let ticks = 0;
  for (let frame = 0; frame < 60 * 60; frame++) {
    const now = frame * FRAME;
    if (now < 59 && trigger(FRAME, true, rate)) arrivals.push(now + ((sent++ * 7) % 5) * 0.01);
    while (arrivals[0] !== undefined && arrivals[0] <= now) {
      arrivals.shift();
      instance.queueShot(player, 0);
    }
    for (; ticks / TICKS_PER_SECOND <= now; ticks++) {
      world.tick();
      fired += instance.firedNear(watcher).length;
    }
  }
  expect(sent).toBeGreaterThan(125);
  expect(fired).toBe(sent);
});

test('replays a flight and removes it at the end', () => {
  const projectiles = createProjectiles(new TileMap(20, 20));
  projectiles.add(shot);
  expect(projectiles.update(0.25, [])[0]?.position).toEqual({ x: 8, y: 5 });
  expect(projectiles.update(0.3, [])).toEqual([]);
  expect(projectiles.update(FRAME, [])).toEqual([]);
});

test('only a projectile that does not pierce stops at a target', () => {
  const projectiles = createProjectiles(new TileMap(20, 20));
  projectiles.add(shot);
  projectiles.add({ ...shot, piercing: true });
  const visible = projectiles.update(0.25, [{ id: 1, kind: Kind.drowner, x: 7, y: 5, health: 1 }]);
  expect(visible.map(({ flight }) => flight.shot.piercing)).toEqual([true]);
});

test('projectiles of players stop at monsters and those of monsters at players', () => {
  for (const [kind, hostile] of [
    [Kind.player, false],
    [Kind.drowner, true],
  ] as const) {
    const projectiles = createProjectiles(new TileMap(20, 20));
    projectiles.add(shot);
    projectiles.add({ ...shot, hostile: true });
    const visible = projectiles.update(0.25, [{ id: 1, kind, x: 7, y: 5, health: 1 }]);
    expect(visible.map(({ flight }) => flight.shot.hostile)).toEqual([hostile]);
  }
});

test('the shot of another player starts at the character, which is drawn in the past', () => {
  const world = new World();
  const { instance, player } = world.join(newProgress(), 'warrior');
  const { player: watcher } = world.join(newProgress(), 'warrior');
  Object.assign(player, { x: watcher.x - 7, y: watcher.y });
  watcher.showsProjectiles = true;
  const interpolation = createInterpolation();
  const projectiles = createProjectiles(instance.map);

  let first: number | undefined;
  for (let frame = 0; frame < 60 && first === undefined; frame++) {
    if (frame % 3 === 0) {
      instance.queueStep(player, { x: 1, y: 0 });
      if (frame === 30) instance.queueShot(player, 0);
      world.tick();
      interpolation.receive(structuredClone(instance.snapshot(watcher)));
      for (const { shot, tick } of instance.firedNear(watcher))
        projectiles.add(shot, interpolation.secondsSince(tick));
    }
    const drawn = interpolation.update(FRAME).find(({ id }) => id === player.id);
    const [projectile] = projectiles.update(FRAME, []);
    if (projectile && drawn) first = projectile.position.x - drawn.x;
  }
  expect(first).toBeGreaterThanOrEqual(-0.1);
  // No farther than it flies in one frame, and this one starts 1.5 times as fast.
  expect(first).toBeLessThan(WEAPONS.warrior.speed * 1.5 * FRAME);
});

test('the client and the server start a shot at the same point', () => {
  const world = new World();
  const { instance, player } = world.join(newProgress(), 'warrior');
  const [predicted] = volley(WEAPONS.warrior, player, 1);
  instance.queueShot(player, 1);
  world.tick();
  expect([...instance.projectiles][0]?.flight.shot).toEqual(predicted);
});

test('tells about the wall that ends a flight, but not about the end of its range', () => {
  const map = new TileMap(20, 20);
  map.fill(Tile.tree, 8, 5);
  const projectiles = createProjectiles(map);
  projectiles.add(shot);
  projectiles.add({ ...shot, y: 10 });
  const ends: Impact[] = [];
  projectiles.update(1, [], (impact) => ends.push(impact));
  expect(ends).toHaveLength(1);
  expect(ends[0]).toMatchObject({ position: { x: 8, y: 5 }, heading: 0 });
  expect(ends[0]?.target).toBeUndefined();
});

test('tells who stopped a projectile, once', () => {
  const projectiles = createProjectiles(new TileMap(20, 20));
  projectiles.add({ ...shot, hostile: true });
  const stopped: number[] = [];
  const player = { id: 7, kind: Kind.player, x: 7, y: 5, health: 1 };
  for (let i = 0; i < 2; i++)
    projectiles.update(0.25, [player], ({ target }) => stopped.push(target?.id ?? 0));
  expect(stopped).toEqual([7]);
});
