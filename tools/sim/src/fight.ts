import {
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
} from '@damn/shared';
import { playerStats } from '../../../apps/server/src/combat.js';
import { endEffects } from '../../../apps/server/src/effects.js';
import { carry } from '../../../apps/server/src/items.js';
import { createRandom } from '../../../apps/server/src/random.js';
import { Instance, World, type Player } from '../../../apps/server/src/world.js';
import { Bot } from './bot.js';

/** Open ground, with the monster far from the middle, where the dead come back. */
const MAP = new TileMap(200, 200);
const HOME = { x: 50, y: 50 };
/** The fight starts out of sight of the monster, in tiles. */
const START = 10;
/** Whoever needs longer than this many seconds will never win. */
const TIMEOUT = 120;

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
  /** HP lost to hits. */
  lost: number;
}

let lastId = 0;

/** Fights one monster to the end with the real rules of the server. */
export function fight(player: Player, kind: MonsterKind, level: number): Fight {
  const instance = new Instance(() => ++lastId, MAP, [{ ...HOME, kind, level }]);
  const [monster] = instance.monsters;
  if (!monster) throw new Error('No monster');
  const angle = Math.random() * 2 * Math.PI;
  Object.assign(player, {
    x: HOME.x + Math.cos(angle) * START,
    y: HOME.y + Math.sin(angle) * START,
    drops: [],
    shots: [],
    queue: [],
  });
  instance.players.add(player);
  const bot = new Bot(instance, player, monster);
  let started = 0;
  let lost = 0;
  let tick = 0;
  const end = (result: Fight['result']): Fight => {
    // Cooldowns go on in the next fight, but nothing else does.
    endEffects(player);
    return { result, seconds: (tick - started) / TICKS_PER_SECOND, lost };
  };
  for (tick = 1; tick <= TIMEOUT * TICKS_PER_SECOND; tick++) {
    bot.act();
    const { x, y, hp } = player;
    instance.tick();
    if (!started && instance.projectiles.size > 0) started = tick;
    // The dead come back in the middle of the map at once.
    if (Math.hypot(player.x - x, player.y - y) > 5) {
      lost += hp;
      return end('died');
    }
    lost += Math.max(0, hp - player.hp);
    if (!instance.monsters.has(monster)) return end('won');
  }
  return end('draw');
}

/** Lets time pass between two fights. */
export function rest(player: Player, seconds: number) {
  const { item } = player;
  const { mana } = playerStats(player);
  player.mana = Math.min(mana, player.mana + mana * MANA_REGENERATION * seconds);
  player.potionPause = 0;
  item.cooldown = Math.max(0, item.cooldown - Math.round(seconds * TICKS_PER_SECOND));
}
