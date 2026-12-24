import {
  BOSS_HP_PER_PLAYER,
  CLASSES,
  DUNGEONS,
  Flight,
  Kind,
  Location,
  TICKS_PER_SECOND,
  Tile,
  volley,
  type ClassId,
  type Shot,
  type Vector,
} from '@damn/shared';
import { afterEach, expect, test, vi } from 'vitest';
import { GATE_TICKS } from './arena.js';
import { duel, enterArena } from './arenaBot.js';
import { bestTier, BOSS_EXTRA_TIERS } from './loot.js';
import type { Player } from './world.js';

afterEach(() => void vi.restoreAllMocks());

const { level } = DUNGEONS[Location.crypt];
const enterCrypt = (classes: ClassId[], seed?: number) => enterArena(Location.crypt, classes, seed);

test('the gate shuts, the boss gets stronger with every player, and opens when it dies', () => {
  const { instance, boss, players, run, tiles } = enterCrypt(['mage', 'archer', 'warrior']);
  const { maxHp } = boss;
  run(GATE_TICKS - 5);
  expect(tiles(Tile.gate)).toBe(0);
  run(10);
  expect(tiles(Tile.gate)).toBe(3);
  expect(boss.maxHp).toBe(Math.round(maxHp * (1 + 2 * BOSS_HP_PER_PLAYER)));
  expect(boss.hp).toBe(boss.maxHp);

  const [mage] = players as [Player];
  // It is past all its rites.
  Object.assign(boss, { hp: 0.001, phase: 9 });
  boss.attackers.add(mage);
  for (const { progress } of players) progress.luck = 70;
  const { drops } = mage;
  Object.assign(mage, { x: boss.x, y: boss.y - 0.5, charge: 1 });
  instance.queueShot(mage, Math.PI / 2);
  run(5);
  expect(instance.monsters.size).toBe(0);
  expect(tiles(Tile.gate)).toBe(0);
  expect(instance.portals.size).toBe(1);
  // Luck comes back to whoever fought it.
  expect(players.map(({ progress }) => progress.luck)).toEqual([75, 70, 70]);
  // The reward for sure.
  expect(mage.drops.length).toBeGreaterThan(drops.length);
  expect(mage.drops[0]?.item).toMatchObject({ tier: bestTier(level) + BOSS_EXTRA_TIERS });
});

test('the fight starts again when nobody is left inside', () => {
  const { instance, boss, players, run, passRite, tiles } = enterCrypt(['mage']);
  const [player] = players as [Player];
  const { maxHp } = boss;
  run(GATE_TICKS + 5);
  boss.hp = boss.maxHp * 0.6;
  passRite();
  expect([...instance.monsters].filter(({ kind }) => kind === Kind['drowned-knight'])).toHaveLength(
    2,
  );
  player.isDead = true;
  run(1);
  expect(tiles(Tile.gate)).toBe(0);
  expect(instance.monsters).toEqual(new Set([boss]));
  expect(boss).toMatchObject({ hp: maxHp, maxHp, state: 'idle', phase: -1, x: boss.home.x });
});

test('nobody hurts the boss from outside and it stays in its arena', () => {
  const { instance, boss, players, run, tiles } = enterCrypt(['archer']);
  const [player] = players as [Player];
  Object.assign(player, { x: boss.x + 30, y: boss.y });
  instance.projectiles.add({
    shooter: player,
    flight: new Flight(
      instance.map,
      volley(player.weapon, { x: boss.x - 2, y: boss.y }, 0)[0] as Shot,
    ),
    damage: 100,
    age: 0,
    hit: new Set(),
  });
  run(10);
  expect(boss).toMatchObject({ hp: boss.maxHp, state: 'idle' });
  expect(tiles(Tile.gate)).toBe(0);
});

test('whoever stands in the door is pushed into the arena, also by someone else', () => {
  for (let seed = 0; seed < 20; seed++) {
    const { instance, boss, players, run } = enterCrypt(['mage', 'archer'], seed);
    const [, late] = players as [Player, Player];
    run(5);
    // The door is wherever the floor goes on behind the walls of the arena.
    const door = [
      { x: boss.x - 10, y: boss.y },
      { x: boss.x + 10, y: boss.y },
      { x: boss.x, y: boss.y - 7 },
      { x: boss.x, y: boss.y + 7 },
    ].find(({ x, y }) => !instance.map.isSolid(Math.floor(x), Math.floor(y))) as Vector;
    Object.assign(late, door);
    run(GATE_TICKS);
    expect(Math.abs(late.x - boss.home.x)).toBeLessThanOrEqual(9.2);
    expect(Math.abs(late.y - boss.home.y)).toBeLessThanOrEqual(6.2);
  }
});

test('deep water comes after a warning and hurts regardless of defence', () => {
  const { instance, boss, players, run, passRite, tiles } = enterCrypt(['welldigger']);
  const [player] = players as [Player];
  run(GATE_TICKS + 5);
  boss.hp = boss.maxHp * 0.6;
  passRite();
  let warned = 0;
  while (tiles(Tile.flood) === 0) {
    run(1);
    if (tiles(Tile.rising) > 0) warned++;
  }
  expect(warned).toBeGreaterThan(1.5 * TICKS_PER_SECOND);
  // Never everywhere.
  expect(tiles(Tile.flood)).toBeLessThan(150);
  Object.assign(player, { x: boss.home.x - 7, y: boss.home.y + 5, hp: 100 });
  for (const monster of instance.monsters) monster.wait = 1000;
  instance.projectiles.clear();
  run(10);
  expect(player.hp).toBeLessThan(80);
});

const LONG = 60_000;

test.each(CLASSES.map(({ id }) => id))(
  'a careful %s can beat the Drowner King alone',
  (id) => {
    expect([1, 2, 3, 4].some((seed) => duel(Location.crypt, [id], seed).isWon)).toBe(true);
  },
  LONG,
);

test(
  'a party can beat the Drowner King, and it takes about as long as alone',
  () => {
    const party: ClassId[] = ['warrior', 'archer', 'mage', 'herbalist'];
    let fight = duel(Location.crypt, party, 1);
    for (let seed = 2; seed <= 3 && !fight.isWon; seed++) fight = duel(Location.crypt, party, seed);
    expect(fight.isWon).toBe(true);
    expect(fight.seconds).toBeGreaterThan(40);
  },
  LONG,
);
