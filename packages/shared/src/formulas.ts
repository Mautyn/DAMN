import type { Progress } from './character.js';
import type { Species } from './monster.js';
import { MAX_LEVEL } from './stats.js';

/** The formulas of combat and levelling, see docs/GDD.md. */

/** The damage of one projectile of a player, before the target's defence. */
export const playerDamage = (weaponBase: number, tier: number, attack: number) =>
  weaponBase * (1 + 0.22 * tier) * (0.5 + attack / 50);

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

/** Scales the HP a species has on level 1. */
export const monsterHp = (baseHp: number, level: number) =>
  Math.round(baseHp * (1 + 0.1 * (level - 1) + 0.013 * (level - 1) ** 2));

/** Scales the damage an attack has on level 1. For the usual 12 it grows by 3.3 per level. */
export const monsterDamage = (baseDamage: number, level: number) =>
  baseDamage * (1 + (3.3 / 12) * (level - 1));

export const monsterDefence = (level: number) => 0.8 * level;

/** What a regular monster is worth to a character of a similar level. */
export const monsterXp = (level: number) => 10 + 5 * level;

/** The HP a typical regular monster has on level 1. */
const REGULAR_HP = 70;

/** How many times the XP of a regular monster this one gives. The strong ones are worth their HP. */
export function xpShare({ rank, hp }: Pick<Species, 'rank' | 'hp'>) {
  switch (rank) {
    case 'elite':
    case 'miniboss':
    case 'boss':
      return hp / REGULAR_HP;
    case 'leader':
      return 3;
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
  Math.round(0.3 * level ** 3 + 6 * level ** 2 + 35 * level);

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
