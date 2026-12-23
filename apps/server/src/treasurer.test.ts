import {
  Kind,
  Location,
  newProgress,
  TICKS_PER_SECOND,
  Tile,
  TileMap,
  type ClassId,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { groatsAt, SACK } from './loot.js';
import type { Monster } from './monsters.js';
import { BREATH, CHASE, PAUSE, PIECES, randomPause, SPRINT } from './treasurer.js';
import { Instance, VIEW, World, type Player } from './world.js';

const START = { x: 20, y: 20 };

/** A player on an endless meadow far from the starting point, without any other monsters. */
function meadow(classId: ClassId = 'warrior') {
  let id = 100;
  const map = new TileMap(400, 400);
  map.fill(Tile.grass, 0, 0, 400, 400);
  const instance = new Instance(() => ++id, map, [], Location.outlands, START);
  const join = (x: number, y: number) => {
    const { player } = new World().join(newProgress(), classId);
    player.id = ++id;
    instance.enter(player, { x, y });
    return player;
  };
  const player = join(200, 200);
  const treasurer = () => [...instance.monsters][0];
  return { instance, player, join, treasurer };
}

const away = (a: Player, b: Monster) => Math.hypot(a.x - b.x, a.y - b.y);

/** Brings a treasurer and waits until he runs from the player, who stands still. */
function frightened() {
  const world = meadow();
  world.player.untilTreasurer = 0;
  let found: Monster | undefined;
  for (let i = 0; i < 20 * TICKS_PER_SECOND && found?.state !== 'flee'; i++) {
    world.instance.tick();
    found = world.treasurer();
  }
  if (found?.state !== 'flee') throw new Error('No treasurer has come');
  return { ...world, monster: found };
}

/** Hits him with the next tick, for this part of his full HP. */
function hit({ instance, player }: ReturnType<typeof frightened>, monster: Monster, share: number) {
  // More than enough, because the exact HP left are set right after.
  const left = Math.max(0, monster.hp - share * monster.maxHp);
  monster.hp = left + 0.001;
  instance['hit'](monster, player, left === 0 ? 1e6 : 0);
}

test('he comes from out of sight after a few minutes and not again soon', () => {
  const { instance, player, join, treasurer } = meadow();
  const friend = join(205, 200);
  friend.untilTreasurer = 5000;
  player.untilTreasurer = 3;
  for (let i = 0; i < 3; i++) instance.tick();
  expect(treasurer()).toBeUndefined();
  let ticks = 0;
  while (!treasurer() && ticks++ < 100) instance.tick();
  const { kind, x, y } = treasurer() ?? {};
  expect(kind).toBe(Kind.treasurer);
  const isSeen =
    Math.abs((x ?? 0) - player.x) < VIEW.x - 1 && Math.abs((y ?? 0) - player.y) < VIEW.y - 1;
  expect(isSeen).toBe(false);
  // They share this one.
  for (const { untilTreasurer } of [player, friend])
    expect(untilTreasurer).toBeGreaterThan(PAUSE.min * TICKS_PER_SECOND - 200);
});

test('the pauses between two of them stay within their limits', () => {
  for (let i = 0; i < 100; i++) {
    expect(randomPause()).toBeGreaterThanOrEqual(PAUSE.min * TICKS_PER_SECOND);
    expect(randomPause()).toBeLessThanOrEqual(PAUSE.max * TICKS_PER_SECOND);
  }
});

test('he never comes to the starting point', () => {
  const { instance, player, treasurer } = meadow();
  Object.assign(player, { ...START, untilTreasurer: 0 });
  for (let i = 0; i < 200; i++) instance.tick();
  expect(treasurer()).toBeUndefined();
});

test('he runs away without attacking, slower on average than anyone', () => {
  const { instance, player, monster } = frightened();
  const before = { x: monster.x, y: monster.y };
  const cycle = SPRINT.seconds + BREATH.seconds;
  // Chased at the same distance all the time.
  for (let i = 0; i < cycle * TICKS_PER_SECOND; i++) {
    Object.assign(player, { x: monster.x - 5, y: monster.y });
    instance.tick();
  }
  const run = Math.hypot(monster.x - before.x, monster.y - before.y);
  expect(run / cycle).toBeGreaterThan(3.5);
  expect(run / cycle).toBeLessThan(5);
  expect(instance.projectiles.size).toBe(0);
});

test('he waits for whoever has lost him', () => {
  const { instance, player, monster } = frightened();
  for (let i = 0; i < 10 * TICKS_PER_SECOND; i++) instance.tick();
  expect(away(player, monster)).toBeGreaterThan(9);
  expect(away(player, monster)).toBeLessThan(12);
});

test('pieces of his loot fall out where he is hit, only for those who hurt him', () => {
  const world = frightened();
  const { player, join, monster } = world;
  const witness = join(player.x, player.y);
  hit(world, monster, 0.1);
  expect(player.drops).toHaveLength(0);
  hit(world, monster, 0.15);
  // Either an item, maybe with one for another class, or a potion.
  expect(new Set(player.drops.map(({ x, y }) => `${x} ${y}`))).toEqual(
    new Set([`${monster.x} ${monster.y}`]),
  );
  const first = player.drops.length;
  expect(first).toBeGreaterThan(0);
  hit(world, monster, 0.4);
  expect(player.drops.length).toBeGreaterThanOrEqual(first + 2);
  expect(witness.drops).toHaveLength(0);
  expect(player.progress.coins).toBe(3 * groatsAt(monster.level, SACK.piece));
  expect(witness.progress.coins).toBe(0);
});

test('one deadly hit brings all pieces and what is left in the sack, and he stays dead', () => {
  const world = frightened();
  const { instance, player, monster } = world;
  hit(world, monster, 1);
  const { level } = monster;
  expect(player.progress.coins).toBe(
    PIECES * groatsAt(level, SACK.piece) + groatsAt(level, SACK.rest),
  );
  // The last ones are an item and a potion.
  expect(player.drops.length).toBeGreaterThanOrEqual(PIECES + 2);
  expect(player.progress.xp + player.progress.level).toBeGreaterThan(1);
  for (let i = 0; i < 3 * 60 * TICKS_PER_SECOND + 10; i++) instance.tick();
  expect(instance.monsters.size).toBe(0);
});

test('he gets away in the end, and nothing hurts him on his way down', () => {
  const world = frightened();
  const { instance, player, monster } = world;
  let ticks = 0;
  while (monster.health > 0 && ticks < 2 * CHASE * TICKS_PER_SECOND) {
    instance.tick();
    ticks++;
  }
  expect(ticks).toBeGreaterThan((CHASE - 2) * TICKS_PER_SECOND);
  expect(ticks).toBeLessThanOrEqual(CHASE * TICKS_PER_SECOND);
  // The client sees him climb into his hole.
  expect(instance.monsters.has(monster)).toBe(true);
  instance['hit'](monster, player, 1e6);
  expect(player.drops).toHaveLength(0);
  for (let i = 0; i < TICKS_PER_SECOND; i++) instance.tick();
  expect(instance.monsters.size).toBe(0);
});
