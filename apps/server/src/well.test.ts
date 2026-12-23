import {
  CLASSES,
  Kind,
  Location,
  TICKS_PER_SECOND,
  Tile,
  WELL_WARNING,
  type ClassId,
} from '@damn/shared';
import { afterEach, expect, test, vi } from 'vitest';
import { GATE_TICKS } from './arena.js';
import { duel, enterArena } from './arenaBot.js';
import type { Player } from './world.js';

afterEach(() => void vi.restoreAllMocks());

/** The fight with the Bies of the Well with this part of its HP left. */
function startAt(health: number) {
  const fight = enterArena(Location.bottom, ['mage']);
  const { boss, players, run, passRite, tiles } = fight;
  for (let tick = 0; tick < GATE_TICKS + 5; tick++) {
    // Nobody dies before the test begins.
    for (const player of players) player.hp = 1e6;
    run(1);
  }
  boss.hp = boss.maxHp * health;
  passRite();
  /** Runs until some wells glow, or until none do. Returns how many ticks it took. */
  const runUntilWells = (glow: boolean) => {
    for (let ticks = 0; ticks < 20 * TICKS_PER_SECOND; ticks++) {
      if (tiles(Tile.waking) > 0 === glow) return ticks;
      // This player only watches.
      for (const player of players) player.hp = 1e6;
      run(1);
    }
    throw new Error('The wells have not changed');
  };
  return { ...fight, runUntilWells };
}

test('the arena has four wells, and they sleep until the boss is hurt', () => {
  const { boss, run, tiles } = enterArena(Location.bottom, ['mage']);
  expect(boss.kind).toBe(Kind['well-bies']);
  expect(tiles(Tile.shaft)).toBe(4);
  run(20 * TICKS_PER_SECOND);
  expect(tiles(Tile.waking)).toBe(0);
});

test('the boss leaps out of a well that has glowed for a while', () => {
  const { instance, boss, tiles, runUntilWells } = startAt(0.6);
  for (let leaps = 0; leaps < 5; leaps++) {
    runUntilWells(true);
    // Two wells, each with everything around its mouth.
    expect(tiles(Tile.waking)).toBe(16);
    const before = { x: boss.x, y: boss.y };
    expect(runUntilWells(false)).toBe(WELL_WARNING * TICKS_PER_SECOND);
    expect(Math.hypot(boss.x - before.x, boss.y - before.y)).toBeGreaterThan(2);
    expect(instance.map.at(Math.floor(boss.x), Math.floor(boss.y))).toBe(Tile.shaft);
  }
});

test('at last the boss stays in the middle and three wells erupt at a time', () => {
  const { instance, boss, tiles, runUntilWells } = startAt(0.3);
  runUntilWells(true);
  expect(tiles(Tile.waking)).toBe(24);
  runUntilWells(false);
  const wells = [...instance.projectiles]
    .filter(({ age }) => age === 0)
    .map(({ flight: { shot } }) => `${shot.x},${shot.y}`)
    .filter((at) => at !== `${boss.x},${boss.y - 0.2}`);
  expect(new Set(wells).size).toBe(3);
  expect(boss).toMatchObject({ x: boss.home.x, y: boss.home.y });
});

test('the wells go out when nobody is left inside', () => {
  const { boss, players, run, tiles, runUntilWells } = startAt(0.6);
  const [player] = players as [Player];
  runUntilWells(true);
  player.isDead = true;
  run(1);
  expect([tiles(Tile.waking), tiles(Tile.shaft), tiles(Tile.gate)]).toEqual([0, 4, 0]);
  expect(boss).toMatchObject({ health: 1, state: 'idle', x: boss.home.x, y: boss.home.y });
  run(20 * TICKS_PER_SECOND);
  expect(tiles(Tile.waking)).toBe(0);
});

const LONG = 60_000;

test.each(CLASSES.map(({ id }) => id))(
  'a careful %s can beat the Bies of the Well alone',
  (id) => {
    const isWon = [1, 2, 3, 4].some((seed) => duel(Location.bottom, [id], seed).isWon);
    expect(isWon).toBe(true);
  },
  LONG,
);

test(
  'a party can beat the Bies of the Well, and it takes about as long as alone',
  () => {
    const party: ClassId[] = ['warrior', 'archer', 'mage', 'herbalist'];
    let fight = duel(Location.bottom, party, 1);
    for (let seed = 2; seed <= 3 && !fight.isWon; seed++)
      fight = duel(Location.bottom, party, seed);
    expect(fight.isWon).toBe(true);
    expect(fight.seconds).toBeGreaterThan(60);
  },
  LONG,
);
