import type { ClassId } from './character.js';
import { TICKS_PER_SECOND } from './movement.js';
import { Look, type Volley } from './projectile.js';

/** The class items, see docs/GDD.md. Balance changes belong in the table. */

interface ClassItem {
  name: string;
  /** Seconds. */
  duration: number;
  /** What one use costs. This and not the cooldown limits how often the item is used. */
  mana: number;
  /**
   * Seconds from a use until the next one. It may come before the effect ends: an effect around the
   * user then lasts longer, and one on a spot works next to the earlier one.
   */
  cooldown: number;
  /** How far the effect reaches from its middle, in tiles. */
  radius: number;
  /** How far away the target spot can be, in tiles. With 0 the effect surrounds the user. */
  range: number;
}

/**
 * What an item makes of attacks: this many more projectiles, each with a part of the usual damage.
 */
interface Fan {
  more: number;
  part: number;
  /** Whether they fly on through everything they hit, also when those of the weapon do not. */
  piercing?: boolean;
  /** The angle between neighbours, in radians. */
  spread: number;
  /** How much farther they fly, in tiles. */
  reach?: number;
  /** What they look like, instead of what the weapon says. */
  look?: Look;
}

/**
 * Shares are on tier 0, see `strengthen`. Damage is a base like that of a weapon, see
 * `playerDamage`.
 */
export const CLASS_ITEMS = {
  warrior: {
    name: 'War Horn',
    duration: 2,
    mana: 33,
    cooldown: 1,
    radius: 5,
    range: 0,
    fireRate: 0.3,
    speed: 0.15,
    /** The part of both bonuses that allies in the radius get. */
    allies: 0.5,
    /**
     * Flies from the user towards the target spot. Hurts and stuns every monster closer to its
     * middle than the radius. `reach` is in tiles and `speed` in tiles per second.
     */
    blade: { damage: 40, radius: 1.4, reach: 9, speed: 20, stun: 0.6 },
    /** The attacks of the user, for as long as the horn works. */
    fan: { more: 0, part: 0.7, spread: 0, piercing: true, reach: 2.5, look: Look.blade },
  },
  welldigger: {
    name: 'Lantern',
    duration: 2,
    mana: 33,
    cooldown: 1,
    radius: 8,
    range: 0,
    /**
     * They circle around the user, and each stops one projectile. Then it flies at whoever fired
     * it, up to `reach` tiles away, and hurts all monsters around the spot it hits. Those left at
     * the end, or at the next use, fly at a monster too.
     */
    stones: { count: 3, damage: 16, radius: 1.3, reach: 9, delay: 0.3 },
  },
  archer: {
    name: 'Quiver',
    duration: 2,
    mana: 24,
    cooldown: 1,
    radius: 2,
    range: 9,
    slow: 0.4,
    /** Of each hit, two per second. */
    damage: 20,
    /** The attacks of the user, for as long as the arrows of the latest use fall. */
    fan: { more: 2, part: 0.5, spread: 0.07 },
  },
  shade: {
    name: 'Cloak',
    duration: 3,
    mana: 26,
    cooldown: 1,
    radius: 0,
    range: 0,
    /** Added to the damage of the first attack. */
    ambush: 0.75,
    /** The user is at the target spot at once, up to this far away, in tiles. */
    blink: 4.5,
    /** The first attack. */
    fan: { more: 4, part: 0.5, spread: 0.2, piercing: true },
    /** Mana for a kill with the first attack, once for each use. */
    refund: 15,
  },
  mage: {
    name: 'Tome',
    duration: 2,
    mana: 28,
    cooldown: 1,
    radius: 2,
    range: 8,
    explosion: 45,
    /** Of each hit of the burning ground, one per second. */
    damage: 12,
    /** Whatever the item kills explodes as well, up to `most` times for each use. */
    chain: { damage: 30, radius: 1.8, delay: 0.15, most: 12 },
  },
  herbalist: {
    name: 'Censer',
    duration: 4,
    mana: 40,
    cooldown: 1,
    radius: 5,
    range: 0,
    /** The part of the full HP restored over the whole duration. */
    healing: 0.3,
    /**
     * Once per second they hurt the nearest monsters, and each gives everyone healed this share.
     * For a while those monsters take more damage from everyone, `weakness` on every tier.
     */
    thorns: { damage: 26, radius: 4.5, targets: 5, healing: 0.005, weakness: 0.15, seconds: 2 },
  },
} as const satisfies Record<ClassId, ClassItem & Record<string, unknown>>;

/** What happens in one moment when class items work, for the clients to show. */
export const FEATS = ['cleave', 'stun', 'raise', 'hurl', 'blink', 'blast', 'thorns'] as const;
export type Feat = (typeof FEATS)[number];

/** The attack of a class while its item changes attacks. */
export function fanOf<T extends Volley>(classId: ClassId, weapon: T): T {
  const item = CLASS_ITEMS[classId];
  if (!('fan' in item)) return weapon;
  const { more, part, spread, piercing = weapon.piercing, reach = 0, look }: Fan = item.fan;
  return {
    ...weapon,
    damage: weapon.damage * part,
    projectiles: weapon.projectiles + more,
    spread: Math.max(weapon.spread, spread),
    range: weapon.range + reach,
    look: look ?? weapon.look,
    piercing,
  };
}

/**
 * The wave that a whole Drowned Crown adds to any class item. It starts at the user, wherever the
 * item is aimed.
 */
export const WAVE = {
  /** How far it reaches, in tiles. */
  radius: 4,
  /** How far it pushes a monster, in tiles. */
  push: 3,
  /** How long that takes. The monster does nothing else in the meantime. */
  seconds: 0.3,
} as const;

/**
 * A share from the table for an item of this tier. From tier 7 on it grows more slowly, or a slowed
 * monster would stand still.
 */
export const strengthen = (share: number, tier: number) =>
  share * (1 + 0.1 * Math.min(tier, 7) + 0.02 * Math.max(0, tier - 7));

/** Seconds to whole server ticks. */
export const toTicks = (seconds: number) => Math.round(seconds * TICKS_PER_SECOND);
