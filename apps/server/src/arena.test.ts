import {
  BOSS_HP_PER_PLAYER,
  CLASSES,
  DUNGEONS,
  Flight,
  itemFor,
  Kind,
  Location,
  newProgress,
  TICKS_PER_SECOND,
  Tile,
  volley,
  walk,
  type ClassId,
  type Shot,
  type TileMap,
  type Vector,
} from '@damn/shared';
import { afterEach, expect, test, vi } from 'vitest';
import { GATE_TICKS } from './arena.js';
import { carry, NOTHING } from './items.js';
import { bestTier } from './loot.js';
import type { Monster } from './monsters.js';
import { createRandom } from './random.js';
import { speedOf } from './combat.js';
import { World, type Player } from './world.js';

afterEach(() => void vi.restoreAllMocks());

const { level } = DUNGEONS[Location.crypt];
const DIRECTIONS: Vector[] = [
  { x: 0, y: 0 },
  ...Array.from({ length: 16 }, (_, i) => ({
    x: Math.cos((i * Math.PI) / 8),
    y: Math.sin((i * Math.PI) / 8),
  })),
];

/** The arena of the Sunken Crypt with these players next to the wall, and nobody else. */
function enterArena(classes: ClassId[], seed = 1) {
  vi.spyOn(Math, 'random').mockImplementation(createRandom(seed));
  const world = new World(Location.crypt);
  const joined = classes.map((id) => world.join({ ...newProgress(), level }, id));
  const { instance } = joined[0] as (typeof joined)[number];
  const boss = [...instance.monsters].find(({ home }) => home.isBoss) as Monster;
  for (const monster of instance.monsters) if (monster !== boss) instance.monsters.delete(monster);
  const players = joined.map(({ player }) => player);
  players.forEach((player, i) => {
    Object.assign(player, { x: boss.x - 3 + i + (seed % 5), y: boss.y + 5 });
    // What the first monsters of this level drop, and nothing rare.
    const items = (['weapon', 'classItem', 'armour', 'ring'] as const).map((kind, n) => ({
      ...(NOTHING[n] ?? {}),
      id: `${i}-${n}`,
      item: itemFor(player.class, kind, bestTier(level) - 1, 'basic'),
    }));
    carry(player, items);
    player.hp = 1e6;
  });
  const run = (count: number) => {
    for (let i = 0; i < count; i++) instance.tick();
  };
  const tiles = (tile: Tile) => instance.map.tiles.filter((other) => other === tile).length;
  return { world, instance, boss, players, run, tiles };
}

test('the gate shuts, the boss gets stronger with every player, and opens when it dies', () => {
  const { instance, boss, players, run, tiles } = enterArena(['mage', 'archer', 'warrior']);
  const { maxHp } = boss;
  run(GATE_TICKS - 5);
  expect(tiles(Tile.gate)).toBe(0);
  run(10);
  expect(tiles(Tile.gate)).toBe(3);
  expect(boss.maxHp).toBe(Math.round(maxHp * (1 + 2 * BOSS_HP_PER_PLAYER)));
  expect(boss.hp).toBe(boss.maxHp);

  const [mage] = players as [Player];
  boss.hp = 0.001;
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
  expect(mage.drops[0]?.item).toMatchObject({ tier: bestTier(level) });
});

test('the fight starts again when nobody is left inside', () => {
  const { instance, boss, players, run, tiles } = enterArena(['mage']);
  const [player] = players as [Player];
  const { maxHp } = boss;
  run(GATE_TICKS + 5);
  boss.hp = boss.maxHp * 0.6;
  run(10);
  expect([...instance.monsters].filter(({ kind }) => kind === Kind.drowner)).toHaveLength(2);
  player.isDead = true;
  run(1);
  expect(tiles(Tile.gate)).toBe(0);
  expect(instance.monsters).toEqual(new Set([boss]));
  expect(boss).toMatchObject({ hp: maxHp, maxHp, state: 'idle', phase: -1, x: boss.home.x });
});

test('nobody hurts the boss from outside and it stays in its arena', () => {
  const { instance, boss, players, run, tiles } = enterArena(['archer']);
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
    const { instance, boss, players, run } = enterArena(['mage', 'archer'], seed);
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
  const { instance, boss, players, run, tiles } = enterArena(['welldigger']);
  const [player] = players as [Player];
  run(GATE_TICKS + 5);
  boss.hp = boss.maxHp * 0.6;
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

/** How far a careful player thinks ahead, in ticks. */
const LOOKAHEAD = 14;
/** Farther than a player and a projectile can meet in that time, in tiles. */
const NEAR = 9;

const isWet = (tile: Tile) => tile === Tile.flood || tile === Tile.rising;
/** How far a player has to walk to get out of the water, in tiles, or 0 outside of it. */
function tilesToDryFloor(map: TileMap, { x, y }: Vector) {
  const column = Math.floor(x);
  const row = Math.floor(y - 0.2);
  for (let away = 0; away < 12; away++)
    for (const [dx, dy] of [
      [away, 0],
      [-away, 0],
      [0, away],
      [0, -away],
    ] as const) {
      const isFloor = !map.isSolid(column + dx, row + dy);
      if (isFloor && !isWet(map.at(column + dx, row + dy))) return away;
    }
  return 12;
}

/** A player who shoots all the time and steps out of the way of what is about to hit. */
function playWell(player: Player, fight: ReturnType<typeof enterArena>) {
  const { instance, boss } = fight;
  const speed = speedOf(player);
  const reach = player.weapon.range - 0.5;
  const threats = [...instance.projectiles].filter(({ flight }) => flight.shot.hostile);
  /** The parts of flights in each tick that are near enough to matter. */
  const parts = Array.from({ length: LOOKAHEAD }, (_, i) =>
    threats.flatMap(({ flight, age }) => {
      const from = flight.distanceAfter((age + i) / TICKS_PER_SECOND);
      if (from >= flight.length) return [];
      const { x, y } = flight.at(from);
      if (Math.hypot(x - player.x, y - player.y) > NEAR) return [];
      return [{ flight, from, to: flight.distanceAfter((age + i + 1) / TICKS_PER_SECOND) }];
    }),
  );
  let best = { cost: Infinity, direction: { x: 0, y: 0 } };
  for (const direction of DIRECTIONS) {
    let at: Vector = player;
    let cost = 0;
    for (let i = 1; i <= LOOKAHEAD; i++) {
      // A little more than the server checks, to stay clear of everything.
      for (const { flight, from, to } of parts[i - 1] ?? [])
        if (flight.hit(at, from, to, 0.6) !== null) cost += 20 - i;
      at = walk(instance.map, at, direction, speed);
    }
    cost += 10 * tilesToDryFloor(instance.map, at);
    const away = Math.hypot(at.x - boss.x, at.y - 1 - boss.y);
    // Next to the boss there is no time to dodge.
    cost += 2 * Math.max(0, away - reach) + 20 * Math.max(0, 2.5 - away);
    if (cost < best.cost) best = { cost, direction };
  }
  if (best.direction.x || best.direction.y) instance.queueStep(player, best.direction);
  // The helpers first, because they are weak and follow everywhere.
  const near = [...instance.monsters].find(
    (monster) =>
      monster !== boss && Math.hypot(monster.x - player.x, monster.y - player.y) < reach - 0.5,
  );
  const target = near ?? { x: boss.x, y: boss.y - 0.8 };
  instance.queueShot(player, Math.atan2(target.y - player.y, target.x - player.x));
}

/** Plays a whole fight. Returns how it went. */
function duel(classes: ClassId[], seed: number) {
  const fight = enterArena(classes, seed);
  const { instance, boss, players } = fight;
  for (const player of players) player.hp = instance.snapshot(player).maxHp;
  let ticks = 0;
  for (; ticks < 400 * TICKS_PER_SECOND && instance.monsters.has(boss); ticks++) {
    const alive = players.filter(({ isDead }) => !isDead);
    if (alive.length === 0) break;
    for (const player of alive) playWell(player, fight);
    instance.tick();
  }
  const isWon = !instance.monsters.has(boss);
  return { isWon, seconds: ticks / TICKS_PER_SECOND };
}

const LONG = 60_000;

test.each(CLASSES.map(({ id }) => id))(
  'a careful %s can beat the Drowner King alone',
  (id) => {
    expect([1, 2, 3, 4].some((seed) => duel([id], seed).isWon)).toBe(true);
  },
  LONG,
);

test(
  'a party can beat the Drowner King, and it takes about as long as alone',
  () => {
    const party: ClassId[] = ['warrior', 'archer', 'mage', 'herbalist'];
    let fight = duel(party, 1);
    for (let seed = 2; seed <= 3 && !fight.isWon; seed++) fight = duel(party, seed);
    expect(fight.isWon).toBe(true);
    expect(fight.seconds).toBeGreaterThan(60);
  },
  LONG,
);
