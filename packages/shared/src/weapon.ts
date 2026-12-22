import type { ClassId } from './character.js';
import { Look, type Volley } from './projectile.js';

/** The weapons of the classes, see docs/GDD.md. Balance changes belong in the table. */

export interface Weapon extends Volley {
  /** Shots per second, before the shooter's dexterity. */
  rate: number;
}

const DEFAULTS = { piercing: false, hostile: false, projectiles: 1, spread: 0 };

/** The basic weapon of each class. Its damage is the weapon base of tier 0. */
export const WEAPONS: Record<ClassId, Weapon> = {
  warrior: { ...DEFAULTS, look: Look.slash, damage: 31, rate: 1.6, range: 3.5, speed: 14 },
  welldigger: {
    ...DEFAULTS,
    look: Look.pickaxe,
    damage: 36,
    rate: 1.1,
    range: 4.5,
    speed: 12,
    piercing: true,
  },
  archer: { ...DEFAULTS, look: Look.arrow, damage: 25, rate: 1.6, range: 9, speed: 18 },
  shade: { ...DEFAULTS, look: Look.dagger, damage: 20, rate: 2.2, range: 5.5, speed: 16 },
  mage: {
    ...DEFAULTS,
    look: Look.bolt,
    damage: 14,
    rate: 1.6,
    range: 8,
    speed: 15,
    projectiles: 2,
    // As wide as it can be with both still hitting one target at the end of the range.
    spread: 0.12,
  },
  herbalist: { ...DEFAULTS, look: Look.leaf, damage: 28, rate: 1.5, range: 8, speed: 16 },
};
