import {
  DUNGEONS,
  itemFor,
  ITEM_KINDS,
  Location,
  MANA_REGENERATION,
  MAX_TIER,
  newProgress,
  TICKS_PER_SECOND,
  TileMap,
  type ClassId,
  type Item,
  type MonsterKind,
  type Vector,
  type Group,
} from '@damn/shared';
import { playerStats } from '../../../apps/server/src/combat.js';
import { endEffects } from '../../../apps/server/src/effects.js';
import { carry } from '../../../apps/server/src/items.js';
import type { Spawn } from '../../../apps/server/src/monsters.js';
import { createRandom } from '../../../apps/server/src/random.js';
import { passStreak } from '../../../apps/server/src/streak.js';
import { Instance, World, type Player } from '../../../apps/server/src/world.js';
import { Bot, type Skill } from './bot.js';

/** Open ground, with the monster far from the edges. */
const MAP = new TileMap(200, 200);
const HOME = { x: 50, y: 50 };
/** The fight starts out of sight of the monster, in tiles. */
const START = 10;

/** Makes everything random inside repeatable, also in the code of the server. */
export function withSeed<T>(seed: number, run: () => T): T {
  const { random } = Math;
  Math.random = createRandom(seed);
  try {
    return run();
  } finally {
    Math.random = random;
  }
}

/** A character outside any place, with whatever it starts the game with. */
export function createPlayer(classId: ClassId, level = 1): Player {
  const { player } = new World(Location.town).join({ ...newProgress(), level }, classId);
  return player;
}

/** Gives a player exactly these items, one per slot. */
export const equip = (player: Player, items: readonly (Item | null)[]) =>
  carry(
    player,
    items.map((item) => item && { id: item.id, item }),
  );

/** The tier of the items that players of this level usually wear. The journey checks it. */
export const usualTier = (level: number) => Math.min(MAX_TIER, Math.round(0.3 * level));

/** Basic items of one tier in all four slots. Nobody finds armour or a ring of tier 0. */
export const usualItems = (classId: ClassId, level: number) =>
  ITEM_KINDS.map((kind) => {
    const tier = usualTier(level);
    const isFound = tier > 0 || kind === 'weapon' || kind === 'classItem';
    return isFound ? itemFor(classId, kind, tier, 'basic') : null;
  });

export interface Fight {
  /** A draw is a fight that nobody can win in a reasonable time. */
  result: 'won' | 'died' | 'draw';
  /** From the first attack of either side to the end. */
  seconds: number;
  /** HP lost to hits, the mean of the players. */
  lost: number;
}

let lastId = 0;
export const nextId = () => ++lastId;

/** Brings a player to a place, ready for a fight. */
export function enter(instance: Instance, player: Player, { x, y }: Vector) {
  Object.assign(player, { x, y, isDead: false, drops: [], shots: [], queue: [] });
  // Nobody comes back for revenge, or it would join the next fight.
  player.progress.nemesis = null;
  instance.players.add(player);
}

interface Rules {
  /** Whoever needs longer than this many seconds will never win. */
  timeout?: number;
  skill?: Skill;
  /** Unless told otherwise, all monsters have to die. */
  isWon?: () => boolean;
}

/** Lets the players of a place fight its monsters to the end with the real rules of the server. */
export function battle(
  instance: Instance,
  { timeout = 120, skill, isWon = () => instance.monsters.size === 0 }: Rules = {},
): Fight {
  const team = [...instance.players];
  const bots = new Map(team.map((player) => [player, new Bot(instance, player, skill)]));
  let started = 0;
  let lost = 0;
  let tick = 0;
  const end = (result: Fight['result']): Fight => {
    // Cooldowns go on in the next fight, but nothing else does.
    team.forEach(endEffects);
    const seconds = (tick - started) / TICKS_PER_SECOND;
    return { result, seconds, lost: lost / team.length };
  };
  for (tick = 1; tick <= timeout * TICKS_PER_SECOND; tick++) {
    for (const bot of bots.values()) bot.act();
    const before = [...bots.keys()].map((player) => ({ player, hp: player.hp }));
    instance.tick();
    if (!started && instance.projectiles.size > 0) started = tick;
    for (const { player, hp } of before) {
      lost += Math.max(0, hp - player.hp);
      if (!player.isDead) continue;
      // The game sends the dead to town.
      instance.players.delete(player);
      bots.delete(player);
    }
    if (bots.size === 0) return end('died');
    if (isWon()) return end('won');
  }
  return end('draw');
}

/** Fights these monsters on open ground. The first of them stands in the middle. */
export function fightAll(player: Player, homes: Spawn[], rules?: Rules): Fight {
  const instance = new Instance(nextId, MAP, homes);
  const angle = Math.random() * 2 * Math.PI;
  enter(instance, player, {
    x: HOME.x + Math.cos(angle) * START,
    y: HOME.y + Math.sin(angle) * START,
  });
  return battle(instance, rules);
}

/** The monsters that live only in dungeons, apart from the bosses. */
const DWELLERS = new Set(
  Object.values(DUNGEONS).flatMap(({ monsters, elite }) => [...monsters, elite]),
);

/** Fights one monster, as strong as in the place where it lives. */
export const fight = (player: Player, kind: MonsterKind, level: number, rules?: Rules) =>
  fightAll(player, [{ ...HOME, kind, level, isInDungeon: DWELLERS.has(kind) }], rules);

/** How far the small ones of a group live from their leader, in tiles. */
const GROUP_RADIUS = 1.9;

/** Fights a leader and as many of its minions as follow it on average. */
export function fightGroup(
  player: Player,
  { leader, minion }: Group,
  level: number,
  rules?: Rules,
) {
  const count = 4;
  const minions = Array.from({ length: count }, (_, i) => ({
    x: HOME.x + Math.cos((i / count) * 2 * Math.PI) * GROUP_RADIUS,
    y: HOME.y + Math.sin((i / count) * 2 * Math.PI) * GROUP_RADIUS,
    kind: minion,
    level,
    group: 1,
  }));
  return fightAll(player, [{ ...HOME, kind: leader, level, group: 1 }, ...minions], rules);
}

/** Lets time pass between two fights. */
export function rest(player: Player, seconds: number) {
  const { item } = player;
  const { mana } = playerStats(player);
  player.mana = Math.min(mana, player.mana + mana * MANA_REGENERATION * seconds);
  player.potionPause = 0;
  passStreak(player, Math.round(seconds * TICKS_PER_SECOND));
  item.cooldown = Math.max(0, item.cooldown - Math.round(seconds * TICKS_PER_SECOND));
}
