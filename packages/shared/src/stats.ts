import type { ClassId } from './character.js';
import { ELIXIR_LIMITS, ELIXIRS, type Elixirs } from './elixir.js';

/** The stats of characters, see docs/GDD.md. Balance changes belong in the table. */

export const MAX_LEVEL = 50;

export interface Stats {
  /** Full health. */
  hp: number;
  /** Full mana, which class items use up. */
  mana: number;
  /** Raises the damage dealt. */
  attack: number;
  /** Taken off the damage of every hit received. */
  defence: number;
  /** Tiles per second. */
  speed: number;
  /** Raises the fire rate. */
  dexterity: number;
}

/**
 * On level 1 and on the highest level. Every level in between adds the same amount. The second number
 * is the base limit of the class: only elixirs and equipment go beyond it.
 */
export const CLASS_STATS: Record<ClassId, Record<keyof Stats, readonly [number, number]>> = {
  warrior: {
    hp: [150, 1500],
    mana: [100, 160],
    attack: [12, 84],
    defence: [6, 74],
    speed: [6.6, 7.1],
    dexterity: [10, 29],
  },
  welldigger: {
    hp: [170, 1395],
    mana: [100, 160],
    attack: [12, 69],
    defence: [8, 74],
    speed: [6.4, 6.9],
    dexterity: [8, 23],
  },
  archer: {
    hp: [110, 796],
    mana: [100, 180],
    attack: [12, 84],
    defence: [2, 25],
    speed: [7, 7.7],
    dexterity: [12, 35],
  },
  shade: {
    hp: [115, 1050],
    mana: [100, 180],
    attack: [11, 81],
    defence: [3, 58],
    speed: [7.5, 8.2],
    dexterity: [14, 41],
  },
  mage: {
    hp: [90, 629],
    mana: [120, 240],
    attack: [15, 104],
    defence: [1, 17],
    speed: [6.7, 7.2],
    dexterity: [11, 34],
  },
  herbalist: {
    hp: [105, 791],
    mana: [120, 240],
    attack: [10, 80],
    defence: [2, 25],
    speed: [6.8, 7.3],
    dexterity: [10, 29],
  },
};

/**
 * The stats of a character without equipment, with the elixirs it has drunk. The client predicts walking with the speed, so this
 * uses only operations with an exactly specified result.
 */
export function statsOf(classId: ClassId, level: number, elixirs: Elixirs = {}): Stats {
  const table = CLASS_STATS[classId];
  const at = ([first, last]: readonly [number, number]) =>
    first + ((last - first) * (level - 1)) / (MAX_LEVEL - 1);
  const drunk = (stat: keyof Stats) => (elixirs[stat] ?? 0) * ELIXIRS[stat].amount;
  return {
    hp: Math.round(at(table.hp)) + drunk('hp'),
    mana: Math.round(at(table.mana)) + drunk('mana'),
    attack: at(table.attack) + drunk('attack'),
    defence: at(table.defence) + drunk('defence'),
    speed: at(table.speed) + drunk('speed'),
    dexterity: at(table.dexterity) + drunk('dexterity'),
  };
}

/** The highest stats a class can have without equipment: from levels alone, and with all elixirs. */
export const statLimits = (classId: ClassId) => ({
  base: statsOf(classId, MAX_LEVEL),
  full: statsOf(classId, MAX_LEVEL, ELIXIR_LIMITS[classId]),
});
