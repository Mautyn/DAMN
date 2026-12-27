import type { Progress } from './character.js';
import { MAX_TIER } from './itemModels.js';
import type { MonsterRank, Species } from './monster.js';
import { MAX_LEVEL } from './stats.js';

/** The formulas of combat and levelling, see docs/GDD.md. */

/** The damage of one projectile of a player, before the target's defence. */
export const playerDamage = (weaponBase: number, tier: number, attack: number) =>
  weaponBase * tierDamage(tier) * (0.5 + attack / 50);

/** Every tier adds the same part to the damage, so a better item is felt at every point of the game. */
export const tierDamage = (tier: number) => 1.18 ** tier;

/** The tier of the basic items that players of this level usually wear, not rounded. */
const usualTier = (level: number) => Math.min(MAX_TIER, 0.3 * level);

/**
 * How many times tougher monsters are than their design, which knew items that added 22% of the
 * damage of tier 0 per tier. With the usual basic items a fight takes as long as it was designed to,
 * and whatever is better than those makes it shorter.
 */
const toughness = (level: number) => tierDamage(usualTier(level)) / (1 + 0.22 * usualTier(level));

/**
 * The same for their damage, because armour and rings give more than the design knew: nothing on
 * the first level and this much on the highest one.
 */
const FIERCENESS = 0.23;
const fierceness = (level: number) => 1 + FIERCENESS * (usualTier(level) / MAX_TIER);

/** What is left of the damage of a hit. Never nothing, so no target is immune. */
export const reduceDamage = (damage: number, defence: number) =>
  Math.max(0.15 * damage, damage - defence);

/** Shots per second. */
export const fireRate = (weaponRate: number, dexterity: number) =>
  weaponRate * (1 + dexterity / 75);

/** The part of the full HP that a character regains each second. */
export const REGENERATION = 0.01;
/** The part of the full mana that a character regains each second. */
export const MANA_REGENERATION = 0.02;

/**
 * The part of its designed HP and damage that a monster in the Outlands has. There are many of them,
 * so they have to die quickly, and what makes them exciting is their speed.
 */
const OUTLANDS = { hp: 0.5, damage: 0.85 };
/** The same in the easiest dungeons and in the hardest ones. */
const DUNGEON = {
  hp: { first: 0.6, last: 1.2 },
  damage: { first: 0.85, last: 1.1 },
};
/** Bosses throw so much at once that they are deadly with less. */
const DUNGEON_BOSS: typeof DUNGEON = {
  hp: { first: 0.8, last: 1.3 },
  damage: { first: 0.85, last: 1 },
};
/**
 * Below the hardest dungeons there are levels for those with the best items. From this level on
 * each one makes all monsters this many times stronger, on top of the usual.
 */
const ABYSS = { from: 52, hp: 1.05, damage: 1.02 };
const abyss = (what: 'hp' | 'damage', level: number) =>
  ABYSS[what] ** Math.max(0, level - ABYSS.from);

/** Up to the first level dungeons are the easiest, and from the last one on they are the hardest. */
const DUNGEON_LEVELS = { first: 10, last: 44 };
/**
 * On top of that for the regular monsters of the hardest dungeons. There are many of them on the
 * way to the boss, so they die quickly, but have to be taken seriously.
 */
const HARDEST_REGULAR = { hp: 0.6, damage: 1.2 };

/** How strong a monster of a dungeon is. Most of the way to the hardest ones is near its end. */
function inDungeon(what: keyof typeof DUNGEON, level: number, rank: MonsterRank) {
  const { first, last } = (rank === 'boss' ? DUNGEON_BOSS : DUNGEON)[what];
  const way = (level - DUNGEON_LEVELS.first) / (DUNGEON_LEVELS.last - DUNGEON_LEVELS.first);
  const share = first + (last - first) * Math.max(0, Math.min(1, way)) ** 2;
  const isHardestRegular = rank === 'regular' && level >= DUNGEON_LEVELS.last;
  return share * abyss(what, level) * (isHardestRegular ? HARDEST_REGULAR[what] : 1);
}

/**
 * The part of their designed HP that the strong ones have on every level, so that no fight in the
 * open drags on. Their XP still follows the designed HP.
 */
const RANK_HP: Partial<Record<MonsterRank, number>> = {
  elite: 0.6,
  leader: 0.6,
  miniboss: 0.75,
  mighty: 0.8,
};

/** The part of their damage that monsters have on level 1. It grows to all of it by `until`. */
const GENTLE = { first: 0.65, until: 20 };

/** New characters have few items and little HP, but meet whole packs of quick monsters. */
const gentle = (level: number) =>
  GENTLE.first + (1 - GENTLE.first) * Math.min(1, (level - 1) / (GENTLE.until - 1));

/** Scales the designed HP of a species. The difficulty of the game is in the farthest dungeons. */
export function monsterHp(
  baseHp: number,
  level: number,
  rank: MonsterRank = 'regular',
  isInDungeon = false,
) {
  const share = isInDungeon ? inDungeon('hp', level, rank) : OUTLANDS.hp;
  return Math.round(
    (RANK_HP[rank] ?? 1) *
      share *
      toughness(level) *
      baseHp *
      (1 + 0.1 * (level - 1) + 0.013 * (level - 1) ** 2),
  );
}

/** Scales the designed damage of an attack. For the usual 12 the design adds 3.3 per level. */
export const monsterDamage = (
  baseDamage: number,
  level: number,
  rank: MonsterRank = 'regular',
  isInDungeon = false,
) =>
  (isInDungeon ? inDungeon('damage', level, rank) : OUTLANDS.damage) *
  gentle(level) *
  fierceness(level) *
  baseDamage *
  (1 + (3.3 / 12) * (level - 1));

export const monsterDefence = (level: number) => 0.8 * level * toughness(level);

/** What a regular monster is worth to a character of a similar level. */
export const monsterXp = (level: number) => 10 + 5 * level;

/** The designed HP of a typical regular monster. */
const REGULAR_HP = 70;

/** How many times the XP of a regular monster this one gives. The strong ones are worth their HP. */
export function xpShare({ rank, hp }: Pick<Species, 'rank' | 'hp'>) {
  switch (rank) {
    case 'elite':
    case 'miniboss':
    case 'boss':
    case 'runaway':
      return hp / REGULAR_HP;
    case 'leader':
      return 3;
    case 'mighty':
      return 1.7;
    case 'minion':
      return 0.4;
    default:
      return 1;
  }
}

/** How many levels below the player a monster can be and still give the full reward. */
const FULL_REWARD_LEVELS = 5;

/** The part of the XP and points a monster gives, which is less when it is far too weak. */
export const rewardShare = (playerLevel: number, monsterLevel: number) =>
  Math.min(1, Math.max(0.1, 1 - 0.15 * (playerLevel - monsterLevel - FULL_REWARD_LEVELS)));

/** XP needed to get from this level to the next one. The first levels take only a few kills. */
export const xpToNext = (level: number) =>
  Math.round(0.3 * level ** 3 + 5 * level ** 2 + 32 * level);

/** Adds XP and returns how many levels that gave. On the highest level XP no longer counts. */
export function gainXp(progress: Progress, xp: number) {
  const before = progress.level;
  progress.xp += Math.round(xp);
  while (progress.level < MAX_LEVEL && progress.xp >= xpToNext(progress.level)) {
    progress.xp -= xpToNext(progress.level);
    progress.level++;
  }
  if (progress.level >= MAX_LEVEL) progress.xp = 0;
  return progress.level - before;
}

/**
 * The XP gained between two moments. What did not fit in the highest level is not known, so the
 * step to it counts only as much as was missing.
 */
export function xpBetween(
  before: Pick<Progress, 'level' | 'xp'>,
  after: Pick<Progress, 'level' | 'xp'>,
) {
  let gained = after.xp - before.xp;
  for (let level = before.level; level < after.level; level++) gained += xpToNext(level);
  return gained;
}
