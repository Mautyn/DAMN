import {
  AFFLICTION_DATA,
  DUNGEONS,
  Flight,
  isDungeon,
  Kind,
  Location,
  RITE_GATHER,
  RITE_SPENT,
  riteOf,
  SPENT_SHARE,
  Tile,
  toTicks,
  volley,
  type Affliction,
  type Shot,
} from '@damn/shared';
import { afterEach, expect, test, vi } from 'vitest';
import { afflict, suffer } from './afflictions.js';
import { GATE_TICKS } from './arena.js';
import { enterArena } from './arenaBot.js';
import { damageOf, hurt, speedOf } from './combat.js';
import { createMonster } from './monsters.js';
import type { Player } from './world.js';

afterEach(() => void vi.restoreAllMocks());

type Fight = ReturnType<typeof enterArena>;

/** Right after the boss has entered its first phase. */
function startRite(fight = enterArena(Location.crypt, ['mage'])) {
  const { boss, players, run } = fight;
  const [player] = players as [Player];
  run(GATE_TICKS + 5);
  boss.hp = boss.maxHp * 0.6;
  run(1);
  const watch = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      for (const other of players) other.hp = 1e6;
      run(1);
    }
  };
  return { ...fight, player, watch };
}

/** Hits the boss with one projectile. Returns how much HP that takes. */
function strike({ instance, boss, run }: Fight, player: Player) {
  const before = boss.hp;
  const [shot] = volley(player.weapon, { x: boss.x - 1, y: boss.y - 0.8 }, 0) as [Shot];
  const flight = new Flight(instance.map, shot);
  instance.projectiles.add({ shooter: player, flight, damage: 10, age: 0, hit: new Set() });
  run(5);
  return before - boss.hp;
}

const rite = () => riteOf(Kind['drowner-king'], 0) as NonNullable<ReturnType<typeof riteOf>>;

test('nobody can hurt a boss during a rite, and it stands in the middle', () => {
  const fight = startRite();
  const { boss, player, watch } = fight;
  expect(boss.stance).toBe('warded');
  expect(strike(fight, player)).toBe(0);
  watch(toTicks(RITE_GATHER) + 5);
  expect(boss).toMatchObject({ stance: 'warded', x: boss.home.x, y: boss.home.y });
  expect(strike(fight, player)).toBe(0);
});

test('after a rite the boss is spent, takes more damage, and only then the phase begins', () => {
  const fight = startRite();
  const { instance, boss, player, watch } = fight;
  while (boss.stance === 'warded') watch(1);
  expect(boss.stance).toBe('spent');
  const spent = strike(fight, player);
  expect(instance.monsters.size).toBe(1);
  watch(toTicks(RITE_SPENT));
  expect(boss.stance).toBeNull();
  // Its helpers are here.
  expect(instance.monsters.size).toBeGreaterThan(1);
  for (const monster of instance.monsters) if (monster !== boss) instance.monsters.delete(monster);
  const usual = strike(fight, player);
  expect(usual).toBeGreaterThan(0);
  expect(spent / usual).toBeCloseTo(1 + SPENT_SHARE);
});

test('helpers of a boss are tougher but hit less hard than the same monsters on the way to it', () => {
  const { instance, boss, watch } = startRite(enterArena(Location.treasury, ['mage']));
  while (boss.stance) watch(1);
  const helper = [...instance.monsters].find((monster) => monster !== boss);
  if (!helper) throw new Error('Nobody came');
  const { kind, level, x, y } = helper;
  const other = createMonster(1e6, { kind, level, x, y, isInDungeon: true });
  expect(other.maxHp / helper.maxHp).toBeCloseTo(0.6, 2);
  const [attack] = helper.species.pattern;
  if (!attack) throw new Error('No attack');
  expect(damageOf(other, attack) / damageOf(helper, attack)).toBeCloseTo(1.2);
});

test('not even the hardest hit skips a rite', () => {
  const { boss, players, run } = enterArena(Location.crypt, ['mage']);
  const [player] = players as [Player];
  run(GATE_TICKS + 5);
  for (const [phase, { below }] of (boss.species.phases ?? []).entries()) {
    expect(hurt(boss, 1e9)).toBe(false);
    expect(hurt(boss, 1e9)).toBe(false);
    expect(boss.health).toBeCloseTo(below);
    do {
      player.hp = 1e6;
      run(1);
      expect(boss.phase).toBe(phase);
    } while (boss.stance);
  }
  expect(hurt(boss, 1e9)).toBe(true);
});

test('a rite takes its time and is not repeated when the boss heals a little', () => {
  const { boss, watch } = startRite();
  let ticks = 0;
  while (boss.stance === 'warded') {
    watch(1);
    ticks++;
  }
  expect(ticks).toBeGreaterThanOrEqual(toTicks(rite().seconds));
  expect(ticks).toBeLessThanOrEqual(toTicks(rite().seconds + 2 * RITE_GATHER) + 1);
  while (boss.stance) watch(1);
  boss.hp = boss.maxHp * 0.9;
  watch(2);
  boss.hp = boss.maxHp * 0.6;
  watch(2);
  expect(boss.stance).toBeNull();
});

test('a rite ends at once when nobody is left inside, and the floor is as before', () => {
  const { instance, boss, player, run, tiles, watch } = startRite();
  const isWet = () => tiles(Tile.rising) + tiles(Tile.flood) > 0;
  for (let i = 0; i < 400 && !isWet(); i++) watch(1);
  expect(isWet()).toBe(true);
  player.isDead = true;
  run(1);
  expect(isWet()).toBe(false);
  expect(tiles(Tile.gate)).toBe(0);
  expect(instance.monsters).toEqual(new Set([boss]));
  expect(boss).toMatchObject({ stance: null, phase: -1, health: 1, state: 'idle' });
});

const HAZARDS = [
  Tile.embers,
  Tile.fire,
  Tile.sprouts,
  Tile.brambles,
  Tile.web,
  Tile.curse,
  Tile.waking,
  Tile.lane,
];
const DUNGEON_IDS = Object.values(Location).filter(isDungeon);

test.each(DUNGEON_IDS.map((id) => [String(DUNGEONS[id].boss), id] as const))(
  'the rites of boss %s attack, end and leave nothing behind',
  (_, id) => {
    const fight = enterArena(id, ['mage']);
    const { instance, boss, players, run, tiles } = fight;
    const watch = () => {
      for (const player of players) player.hp = 1e6;
      run(1);
    };
    for (let i = 0; i < GATE_TICKS + 5; i++) watch();
    for (const [phase, { below }] of (boss.species.phases ?? []).entries()) {
      boss.hp = boss.maxHp * (below - 0.01);
      let thrown = 0;
      let floors = 0;
      do {
        watch();
        if (boss.stance !== 'warded') continue;
        thrown += [...instance.projectiles].filter(({ age }) => age === 0).length;
        floors += HAZARDS.some((tile) => tiles(tile) > 0) ? 1 : 0;
      } while (boss.stance === 'warded');
      expect(boss).toMatchObject({ stance: 'spent', phase });
      expect(thrown + floors).toBeGreaterThan(30);
      expect(HAZARDS.map(tiles).reduce((sum, count) => sum + count)).toBe(0);
      while (boss.stance) watch();
    }
  },
);

test.each<[Affliction, (speed: number) => number]>([
  ['chill', (speed) => speed * 0.65],
  ['snare', () => 0],
  ['dread', (speed) => speed * -0.8],
])('%s changes the speed of a player for a while', (id, change) => {
  const { boss, players } = enterArena(Location.crypt, ['mage']);
  const [player] = players as [Player];
  const speed = speedOf(player);
  afflict(player, id, boss);
  expect(speedOf(player)).toBeCloseTo(change(speed));
  for (let i = 0; i < toTicks(AFFLICTION_DATA[id].seconds); i++) suffer(player);
  expect(speedOf(player)).toBeCloseTo(speed);
});

test('nobody is snared again right away', () => {
  const { boss, players } = enterArena(Location.crypt, ['mage']);
  const [player] = players as [Player];
  const { seconds, immunity } = AFFLICTION_DATA.snare;
  afflict(player, 'snare', boss);
  for (let i = 0; i < toTicks(seconds) + 1; i++) suffer(player);
  afflict(player, 'snare', boss);
  expect(speedOf(player)).toBeGreaterThan(0);
  for (let i = 0; i < toTicks(immunity) + 1; i++) suffer(player);
  afflict(player, 'snare', boss);
  expect(speedOf(player)).toBe(0);
});

test('fire burns HP away and can kill, and the drain takes mana', () => {
  const { instance, boss, players } = enterArena(Location.crypt, ['mage']);
  const [player] = players as [Player];
  player.hp = instance.snapshot(player).maxHp;
  const { hp } = player;
  afflict(player, 'burn', boss);
  for (let i = 0; i < toTicks(AFFLICTION_DATA.burn.seconds); i++) expect(suffer(player)).toBeNull();
  expect(player.hp / hp).toBeCloseTo(0.925);
  player.hp = 0.01;
  afflict(player, 'burn', boss);
  expect(suffer(player)).toBe(boss);
  const { mana } = player;
  afflict(player, 'drain', boss);
  expect(player.mana).toBeLessThan(mana);
});

test('nobody dies after winning: the threats of a dead boss are gone with it', () => {
  const { instance, boss, players, run } = enterArena(Location.crypt, ['mage']);
  const [player] = players as [Player];
  const threats = () => [...instance.projectiles].filter(({ flight }) => flight.shot.hostile);
  for (let i = 0; i < 400 && threats().length === 0; i++) {
    player.hp = 1e6;
    run(1);
  }
  expect(threats().length).toBeGreaterThan(0);
  afflict(player, 'burn', boss);
  Object.assign(boss, { hp: 0.001, phase: 9 });
  Object.assign(player, { x: boss.x, y: boss.y - 0.5, hp: 1e6, charge: 1 });
  instance.queueShot(player, Math.PI / 2);
  for (let i = 0; i < 5 && instance.monsters.has(boss); i++) run(1);
  expect(instance.monsters.has(boss)).toBe(false);
  expect(threats()).toEqual([]);
  expect(instance.disarmed).toContain(boss.id);
  expect(suffer(player)).toBeNull();
  expect(player.afflictions.burn).toBeUndefined();
});
