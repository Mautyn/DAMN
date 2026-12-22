import type { ClassId } from './character.js';

/** The stats of characters, see docs/GDD.md. Balance changes belong in the table. */

export const MAX_LEVEL = 20;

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

/** On level 1 and on the highest level. Every level in between adds the same amount. */
export const CLASS_STATS: Record<ClassId, Record<keyof Stats, readonly [number, number]>> = {
  warrior: {
    hp: [150, 568],
    mana: [100, 160],
    attack: [12, 40],
    defence: [6, 23],
    speed: [6, 6.4],
    dexterity: [10, 29],
  },
  welldigger: {
    hp: [170, 645],
    mana: [100, 160],
    attack: [10, 33],
    defence: [8, 29],
    speed: [5.8, 6.2],
    dexterity: [8, 23],
  },
  archer: {
    hp: [110, 376],
    mana: [100, 180],
    attack: [12, 40],
    defence: [2, 11],
    speed: [6.4, 7],
    dexterity: [12, 35],
  },
  shade: {
    hp: [115, 400],
    mana: [100, 180],
    attack: [11, 38],
    defence: [3, 12],
    speed: [6.8, 7.4],
    dexterity: [14, 41],
  },
  mage: {
    hp: [90, 299],
    mana: [120, 240],
    attack: [15, 51],
    defence: [1, 7],
    speed: [6.1, 6.5],
    dexterity: [11, 34],
  },
  herbalist: {
    hp: [105, 371],
    mana: [120, 240],
    attack: [10, 33],
    defence: [2, 11],
    speed: [6.2, 6.6],
    dexterity: [10, 29],
  },
};

/**
 * The stats of a character without equipment. The client predicts walking with the speed, so this
 * uses only operations with an exactly specified result.
 */
export function statsOf(classId: ClassId, level: number): Stats {
  const table = CLASS_STATS[classId];
  const at = ([first, last]: readonly [number, number]) =>
    first + ((last - first) * (level - 1)) / (MAX_LEVEL - 1);
  return {
    hp: Math.round(at(table.hp)),
    mana: Math.round(at(table.mana)),
    attack: at(table.attack),
    defence: at(table.defence),
    speed: at(table.speed),
    dexterity: at(table.dexterity),
  };
}
