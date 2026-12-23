import {
  CHARGE_WARNING,
  CLASSES,
  Kind,
  Location,
  TICKS_PER_SECOND,
  Tile,
  type ClassId,
} from '@damn/shared';
import { afterEach, expect, test, vi } from 'vitest';
import { GATE_TICKS } from './arena.js';
import { duel, enterArena } from './arenaBot.js';
import type { Player } from './world.js';

afterEach(() => void vi.restoreAllMocks());

/** The arena at the moment when the Striga Mother has just chosen where to charge. */
function awaitCharge() {
  const fight = enterArena(Location.nest, ['welldigger']);
  const { boss, players, run } = fight;
  const [player] = players as [Player];
  run(GATE_TICKS + 5);
  const isNew = () => boss.charge?.warning === Math.round(CHARGE_WARNING * TICKS_PER_SECOND);
  for (let i = 0; i < 400 && !isNew(); i++) run(1);
  if (!boss.charge) throw new Error('No charge');
  // Only the charge itself can hurt from now on.
  fight.instance.projectiles.clear();
  player.hp = 1000;
  return { ...fight, player, charge: boss.charge };
}

/** Runs until the charge is over. Returns how many ticks passed before she moved. */
function watchCharge({ boss, run, instance }: ReturnType<typeof awaitCharge>) {
  const { x, y } = boss;
  let warned = 0;
  while (boss.charge) {
    run(1);
    if (boss.x === x && boss.y === y) warned++;
    if (boss.charge) instance.projectiles.clear();
  }
  return warned;
}

test('a charge comes after a warning, runs along its lane and ends with a volley', () => {
  const fight = awaitCharge();
  const { boss, instance, player, tiles, charge } = fight;
  expect(tiles(Tile.lane)).toBeGreaterThan(10);
  // Never everywhere.
  expect(tiles(Tile.lane)).toBeLessThan(90);
  Object.assign(player, { x: boss.home.x, y: boss.home.y });
  const { x, y } = charge.to;
  // Out of the way, on whichever side of the arena is free of the lane.
  const corners = [-7, 7].flatMap((dx) =>
    [-4, 4].map((dy) => ({ x: boss.home.x + dx, y: boss.home.y + dy })),
  );
  const free = corners.find(
    (at) => instance.map.at(Math.floor(at.x), Math.floor(at.y)) !== Tile.lane,
  );
  Object.assign(player, free);
  expect(watchCharge(fight)).toBeGreaterThanOrEqual(CHARGE_WARNING * TICKS_PER_SECOND - 1);
  expect(boss.x).toBeCloseTo(x);
  expect(boss.y).toBeCloseTo(y);
  expect(tiles(Tile.lane)).toBe(0);
  expect(instance.projectiles.size).toBeGreaterThan(10);
  expect(player.hp).toBeGreaterThanOrEqual(1000);
});

test('a charge hits whoever stays on its lane, once', () => {
  const fight = awaitCharge();
  const { player, charge } = fight;
  const { from, to } = charge;
  Object.assign(player, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
  const healths: number[] = [];
  while (fight.boss.charge) {
    fight.instance.projectiles.clear();
    const before = player.hp;
    fight.run(1);
    if (player.hp < before) healths.push(before - player.hp);
  }
  expect(healths).toHaveLength(1);
  expect(healths[0]).toBeGreaterThan(20);
});

test('a charge never leaves the arena, also through the open door', () => {
  const { instance, boss, players, run } = enterArena(Location.nest, ['mage']);
  const [player] = players as [Player];
  run(20);
  const { x, y } = boss.home;
  // The door is wherever the floor goes on behind the walls of the arena.
  const door = [
    { x: x - 9, y },
    { x: x + 9, y },
    { x, y: y - 6 },
    { x, y: y + 6 },
  ].find((at) => {
    const outside = { x: x + (at.x - x) * 1.15, y: y + (at.y - y) * 1.2 };
    return !instance.map.isSolid(Math.floor(outside.x), Math.floor(outside.y));
  }) as Player;
  Object.assign(boss, { x, y, state: 'fight', attack: 3, wait: 0 });
  Object.assign(player, { x: door.x, y: door.y });
  run(1);
  expect(boss.charge).not.toBeNull();
  while (boss.charge) run(1);
  expect(Math.abs(boss.x - x)).toBeLessThanOrEqual(9.6);
  expect(Math.abs(boss.y - y)).toBeLessThanOrEqual(6.6);
  // As far as the door, though.
  expect(Math.hypot(boss.x - x, boss.y - y)).toBeGreaterThan(5);
});

test('she calls her young, and they are gone when nobody is left', () => {
  const { instance, boss, players, run, passRite, tiles } = enterArena(Location.nest, ['mage']);
  const [player] = players as [Player];
  run(GATE_TICKS + 5);
  boss.hp = boss.maxHp * 0.6;
  passRite();
  const young = [...instance.monsters].filter(({ kind }) => kind === Kind['lesser-striga']);
  expect(young).toHaveLength(2);
  for (let i = 0; i < 400 && !boss.charge; i++) {
    player.hp = 1000;
    run(1);
  }
  expect(tiles(Tile.lane)).toBeGreaterThan(0);
  player.isDead = true;
  run(1);
  expect(tiles(Tile.lane)).toBe(0);
  expect(instance.monsters).toEqual(new Set([boss]));
  expect(boss).toMatchObject({ hp: boss.maxHp, state: 'idle', charge: null, x: boss.home.x });
});

const LONG = 60_000;

test.each(CLASSES.map(({ id }) => id))(
  'a careful %s can beat the Striga Mother alone',
  (id) => {
    expect([1, 2, 3, 4].some((seed) => duel(Location.nest, [id], seed).isWon)).toBe(true);
  },
  LONG,
);

test(
  'a party can beat the Striga Mother, and it takes about as long as alone',
  () => {
    const party: ClassId[] = ['warrior', 'archer', 'mage', 'herbalist'];
    let fight = duel(Location.nest, party, 1);
    for (let seed = 2; seed <= 3 && !fight.isWon; seed++) fight = duel(Location.nest, party, seed);
    expect(fight.isWon).toBe(true);
    expect(fight.seconds).toBeGreaterThan(60);
  },
  LONG,
);

test('the death screen blames the boss for a charge', () => {
  const { player, instance, charge } = awaitCharge();
  const { from, to } = charge;
  Object.assign(player, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, hp: 1 });
  for (let i = 0; i < 100 && !player.isDead; i++) {
    instance.projectiles.clear();
    instance.tick();
  }
  expect(player.death?.killer).toMatchObject({ kind: Kind['striga-mother'] });
});
