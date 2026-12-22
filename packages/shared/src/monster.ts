import { Look, type Volley } from './projectile.js';
import { Kind } from './protocol.js';

/** One attack of a pattern. The middle of the volley flies towards the target. */
export interface Attack extends Volley {
  /** Seconds until the next attack. */
  pause: number;
}

/** Decides what a monster drops. */
export type MonsterRank = 'regular' | 'elite' | 'boss';

/** Everything that makes one kind of monster different from another. Distances are in tiles. */
export interface Species {
  rank: MonsterRank;
  /** On level 1, like the damage of the attacks. See `monsterHp` for the other levels. */
  hp: number;
  /** Tiles per second. */
  speed: number;
  /** A player this close gets chased. */
  detection: number;
  /** A chased player this far away has escaped. More than `detection`, or it would flicker. */
  giveUp: number;
  /** How far from its spawn point the monster goes before it turns back. */
  leash: number;
  /** How far from the player it likes to fight. */
  distance: number;
  /** Attacks in the order they come, over and over. */
  pattern: Attack[];
}

/** Below the speed of the slowest class, so that everyone can escape. A test guards it. */
export const MAX_MONSTER_SPEED = 5.2;

const DEFAULTS = {
  rank: 'regular',
  speed: MAX_MONSTER_SPEED,
  detection: 8,
  giveUp: 14,
  leash: 20,
} as const;

const DROPLET: Attack = {
  look: Look.droplet,
  speed: 7,
  range: 7,
  piercing: false,
  hostile: true,
  damage: 12,
  projectiles: 1,
  spread: 0,
  pause: 0.9,
};

export type MonsterKind = Exclude<Kind, typeof Kind.player>;

export const MONSTERS: Record<MonsterKind, Species> = {
  [Kind.drowner]: {
    ...DEFAULTS,
    hp: 70,
    speed: 4.5,
    distance: 4,
    pattern: [DROPLET, DROPLET, { ...DROPLET, projectiles: 3, spread: 0.35, pause: 1.6 }],
  },
};
