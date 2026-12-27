import {
  DUNGEONS,
  itemFor,
  newProgress,
  TICKS_PER_SECOND,
  Tile,
  stride,
  type ClassId,
  type DungeonLocation,
  type Vector,
} from '@damn/shared';
import { vi } from 'vitest';
import { speedOf } from './combat.js';
import { tilesToSafety } from './danger.js';
import { carry, NOTHING } from './items.js';
import { bestTier } from './loot.js';
import type { Monster } from './monsters.js';
import { createRandom } from './random.js';
import { MAX_ROOM } from './rooms.js';
import { World, type Player } from './world.js';

/** Only for tests: a player who fights the boss of a dungeon. */

/** Standing still, or walking in 16 directions at full speed or in short steps. */
const DIRECTIONS: Vector[] = [
  { x: 0, y: 0 },
  ...[1, 0.5].flatMap((pace) =>
    Array.from({ length: 16 }, (_, i) => ({
      x: pace * Math.cos((i * Math.PI) / 8),
      y: pace * Math.sin((i * Math.PI) / 8),
    })),
  ),
];

/**
 * The arena of a dungeon, or its secret one, with these players of its level next to the wall, and nobody else. Needs
 * `Math.random` to be restored after the test.
 */
export function enterArena(
  location: DungeonLocation,
  classes: ClassId[],
  seed = 1,
  isSecret = false,
  rarity: 'basic' | 'rare' = 'basic',
) {
  vi.spyOn(Math, 'random').mockImplementation(createRandom(seed));
  const { level } = DUNGEONS[location];
  const world = new World(location);
  const joined = classes.map((id) => world.join({ ...newProgress(), level }, id));
  const { instance } = joined[0] as (typeof joined)[number];
  if (isSecret) instance.openSecret();
  // The secret one comes last.
  const boss = [...instance.monsters].findLast(({ home }) => home.isBoss) as Monster;
  for (const monster of instance.monsters) if (monster !== boss) instance.monsters.delete(monster);
  const players = joined.map(({ player }) => player);
  players.forEach((player, i) => {
    Object.assign(player, { x: boss.x - 3 + i + (seed % 5), y: boss.y + 5 });
    // What the first monsters of this level drop.
    const items = (['weapon', 'classItem', 'armour', 'ring'] as const).map((kind, n) => ({
      ...(NOTHING[n] ?? {}),
      id: `${i}-${n}`,
      item: itemFor(player.class, kind, bestTier(level) - 1, rarity),
    }));
    carry(player, items);
    player.hp = 1e6;
  });
  const run = (count: number) => {
    for (let i = 0; i < count; i++) instance.tick();
  };
  /** Runs until the boss is done with the rite of its new phase. The players only watch. */
  const passRite = () => {
    do {
      for (const player of players) player.hp = 1e6;
      run(1);
    } while (boss.stance);
  };
  /** How many of these there are in the arena, with its walls. */
  const tiles = (tile: Tile) => {
    const { x, y } = boss.home;
    return Array.from({ length: MAX_ROOM.width * MAX_ROOM.height }, (_, i) =>
      instance.map.at(
        Math.floor(x) - (MAX_ROOM.width - 1) / 2 + (i % MAX_ROOM.width),
        Math.floor(y) - (MAX_ROOM.height - 1) / 2 + Math.floor(i / MAX_ROOM.width),
      ),
    ).filter((other) => other === tile).length;
  };
  return { world, instance, boss, players, run, passRite, tiles };
}

/** How far a careful player thinks ahead, in ticks. */
const LOOKAHEAD = 14;
/** Farther than a player and a projectile can meet in that time, in tiles. */
const NEAR = 9;

/** A player who shoots all the time and steps out of the way of what is about to hit. */
export function playWell(player: Player, fight: ReturnType<typeof enterArena>) {
  const { instance, boss } = fight;
  const speed = speedOf(player);
  const reach = player.weapon.range - 0.5;
  /** Where the boss is, or will be after its charge. */
  const spot = boss.charge?.to ?? boss;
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
      at = stride(instance.map, at, direction, speed);
    }
    cost += 10 * tilesToSafety(instance.map, at);
    const away = Math.hypot(at.x - spot.x, at.y - 1 - spot.y);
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
export function duel(
  location: DungeonLocation,
  classes: ClassId[],
  seed: number,
  isSecret = false,
  rarity: 'basic' | 'rare' = 'basic',
) {
  const fight = enterArena(location, classes, seed, isSecret, rarity);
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
