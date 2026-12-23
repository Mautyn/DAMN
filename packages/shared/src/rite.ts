import type { Attack } from './monster.js';
import type { Vector } from './movement.js';
import { Tile } from './map.js';

/**
 * A rite is a part of the fight with a boss during which nobody can hurt it. It stands in the
 * middle of its arena, throws a wave of attacks that is the same every time, and is spent
 * afterwards. See docs/GDD.md.
 */
export interface Rite {
  /** Shown above the boss. */
  name: string;
  /** How long it lasts from the first moment that something can be thrown. */
  seconds: number;
  /** Seconds for which the boss is spent afterwards, if not `RITE_SPENT`. */
  spent?: number;
  /** In the order they come. */
  casts: Cast[];
}

/** Seconds between the ward and the first attack, enough to read the name and look around. */
export const RITE_GATHER = 1.4;
/** Seconds after a rite during which the boss does nothing and takes more damage. */
export const RITE_SPENT = 4;
/** The share of damage that a spent boss takes on top of the usual. */
export const SPENT_SHARE = 0.5;
/** Seconds for which the wall glows where projectiles are about to come out of it. */
export const WALL_WARNING = 0.9;

/** What a rite puts on the floor. */
export type Hazard = 'water' | 'fire' | 'brambles' | 'web' | 'curse';

interface HazardData {
  tile: Tile;
  /** The same place before that, as a warning. */
  before: Tile;
  /** The part of the full HP that it takes each second. Defence does not help. */
  damage: number;
}

/** Water hurts by the rules of every flood, see `FLOOD_DAMAGE`. */
export const HAZARDS: Record<Hazard, HazardData> = {
  water: { tile: Tile.flood, before: Tile.rising, damage: 0 },
  fire: { tile: Tile.fire, before: Tile.embers, damage: 0.14 },
  brambles: { tile: Tile.brambles, before: Tile.sprouts, damage: 0.07 },
  web: { tile: Tile.web, before: Tile.sprouts, damage: 0 },
  curse: { tile: Tile.curse, before: Tile.waking, damage: 0.14 },
};

/** A part of an arena. The tile is given by how far it is from the home of the boss. */
export type Area = (tile: Vector) => boolean;
export type Side = 'left' | 'right' | 'top' | 'bottom';

/** One moment of a rite, this many seconds after its beginning. */
export type Cast = { at: number } & (
  | {
      t: 'throw';
      /** Aimed at the nearest player, unless it is `fixed`. */
      attack: Attack;
      /** Where it is thrown from, measured from the home of the boss. From the boss if left out. */
      from?: Vector[];
    }
  /** One projectile from every tile of a wall straight ahead, except for the gaps. */
  | {
      t: 'curtain';
      side: Side;
      attack: Attack;
      /** The middles, from that of the wall. */ gaps: number[];
      /** In tiles. */ width: number;
    }
  /** A ring around every player that closes in on them, with a hole somewhere. */
  | {
      t: 'noose';
      attack: Attack;
      radius: number;
      /** How many of its projectiles are missing. */ hole: number;
    }
  /** Something on a part of the floor. */
  | { t: 'ground'; hazard: Hazard; area: Area; warning: number; lasts: number }
  /** The same on every spot where a player stands when the warning begins. */
  | { t: 'spots'; hazard: Hazard; radius: number; warning: number; lasts: number }
);
