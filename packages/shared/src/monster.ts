import { Look, Motion, type Volley } from './projectile.js';
import { Kind } from './protocol.js';

/** One attack of a pattern. The middle of the volley flies towards the target. */
export interface Attack extends Volley {
  /** Seconds until the next attack. */
  pause: number;
}

/**
 * Decides what a monster drops and how much XP it gives. A leader and its minions live together as
 * a group.
 */
export type MonsterRank = 'regular' | 'elite' | 'boss' | 'leader' | 'minion';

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
const ELITE = { ...DEFAULTS, rank: 'elite', detection: 9 } as const;
const LEADER = { ...DEFAULTS, rank: 'leader', detection: 9 } as const;
const MINION = { ...DEFAULTS, rank: 'minion' } as const;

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

/** A fan of projectiles with this angle between neighbours. */
const fan = (projectiles: number, spread: number, changes: Partial<Attack> = {}): Attack => ({
  ...DROPLET,
  projectiles,
  spread,
  ...changes,
});
/** Projectiles in all directions. */
const ring = (projectiles: number, changes: Partial<Attack> = {}) =>
  fan(projectiles, (2 * Math.PI) / projectiles, { speed: 5, pause: 2, ...changes });

const FEATHER: Attack = {
  ...DROPLET,
  look: Look.feather,
  motion: Motion.dart,
  speed: 8,
  damage: 9,
};
const NEEDLE: Attack = {
  ...DROPLET,
  look: Look.needle,
  motion: Motion.dart,
  speed: 10,
  range: 8,
};
const BONE = { look: Look.bone, motion: Motion.heave } as const;
const FANG = { look: Look.fang } as const;
const BUBBLE = { look: Look.bubble, motion: Motion.settle } as const;
const SPARK = { look: Look.spark, motion: Motion.swirl } as const;
const SICKLE = { look: Look.sickle } as const;
const THORN = { look: Look.thorn } as const;
const TRIDENT = { look: Look.trident, motion: Motion.dart, speed: 9 } as const;
const FLAME = { look: Look.flame, motion: Motion.heave, speed: 8, range: 8 } as const;
const HORN = { look: Look.horn } as const;
const EYE = { look: Look.eye, motion: Motion.snake } as const;

export type MonsterKind = Exclude<Kind, typeof Kind.player>;

export const MONSTERS: Record<MonsterKind, Species> = {
  // Meadows
  [Kind.drowner]: {
    ...DEFAULTS,
    hp: 70,
    speed: 4.5,
    distance: 4,
    pattern: [DROPLET, DROPLET, fan(3, 0.35, { pause: 1.6 })],
  },
  /** Slow and strong, has to come close. */
  [Kind.ghoul]: {
    ...DEFAULTS,
    hp: 90,
    speed: 4,
    distance: 2,
    pattern: [
      {
        ...DROPLET,
        ...BONE,
        speed: 8,
        range: 4,
        damage: 15,
        pause: 1.3,
      },
    ],
  },
  /** Weak, but fast and from afar. */
  [Kind.raven]: {
    ...DEFAULTS,
    hp: 45,
    distance: 5,
    pattern: [
      { ...FEATHER, pause: 0.4 },
      { ...FEATHER, pause: 1.8 },
    ],
  },
  /** Swings its scythe in wide arcs. */
  [Kind.scarecrow]: {
    ...ELITE,
    hp: 280,
    speed: 4.4,
    distance: 3,
    pattern: [
      fan(5, 0.3, { ...SICKLE, pause: 1.2 }),
      fan(5, 0.3, { ...SICKLE, pause: 1.2 }),
      ring(10, { ...SICKLE, motion: Motion.swirl }),
    ],
  },

  // Deepwood
  /** Runs up and bites quickly. */
  [Kind.wolf]: {
    ...DEFAULTS,
    hp: 60,
    distance: 1.5,
    pattern: [{ ...DROPLET, ...FANG, speed: 9, range: 3.5, pause: 0.8 }],
  },
  /** Hardly moves and scatters spores. */
  [Kind.toadstool]: {
    ...DEFAULTS,
    hp: 85,
    speed: 2.5,
    distance: 4,
    pattern: [ring(6, { look: Look.spore, motion: Motion.settle, speed: 4 })],
  },
  /** Throws branches in wide fans. */
  [Kind.leshy]: {
    ...DEFAULTS,
    hp: 110,
    speed: 3.8,
    distance: 5,
    pattern: [
      fan(5, 0.3, { ...THORN, motion: Motion.weave, pause: 1.8 }),
      { ...DROPLET, ...THORN },
    ],
  },
  /** A wall of projectiles with gaps, then a ring. */
  [Kind.borovoy]: {
    ...ELITE,
    hp: 320,
    speed: 4,
    distance: 4,
    pattern: [
      fan(7, 0.35, { ...THORN, range: 8, pause: 1.3 }),
      fan(6, 0.35, { ...THORN, range: 8, pause: 1.3 }),
      ring(12, { look: Look.spore, motion: Motion.cross }),
    ],
  },

  // Mire
  /** Pecks in tight groups of three. */
  [Kind.kikimora]: {
    ...DEFAULTS,
    hp: 65,
    speed: 4.8,
    distance: 5,
    pattern: [fan(3, 0.15, { look: Look.needle, motion: Motion.weave, pause: 1.4 })],
  },
  /** Keeps away and shoots slow projectiles all the time. */
  [Kind.wisp]: {
    ...DEFAULTS,
    hp: 45,
    distance: 6,
    pattern: [
      {
        ...DROPLET,
        look: Look.wisp,
        motion: Motion.snake,
        speed: 5,
        range: 8,
        damage: 10,
        pause: 0.8,
      },
    ],
  },
  /** Tough, slow and spits widely. */
  [Kind.toad]: {
    ...DEFAULTS,
    hp: 120,
    speed: 3,
    distance: 3,
    pattern: [fan(4, 0.4, { ...BUBBLE, range: 6, pause: 1.7 })],
  },
  /** Thrusts its trident three times and then makes a wave. */
  [Kind.vodyanoy]: {
    ...ELITE,
    hp: 380,
    speed: 3.6,
    distance: 4,
    pattern: [
      fan(3, 0.2, { ...TRIDENT, pause: 0.6 }),
      fan(3, 0.2, { ...TRIDENT, pause: 0.6 }),
      fan(3, 0.2, { ...TRIDENT, pause: 1.2 }),
      ring(14, { look: Look.bubble, motion: Motion.weave, speed: 4 }),
    ],
  },

  // Cinderlands
  /** Fast claws, always two, that close on the player like pincers. */
  [Kind.striga]: {
    ...DEFAULTS,
    hp: 75,
    distance: 2,
    pattern: [
      fan(2, 0.5, {
        look: Look.claw,
        motion: Motion.cross,
        speed: 8,
        range: 4,
        damage: 11,
        pause: 0.9,
      }),
    ],
  },
  /** Throws sickles that come back, and then a needle straight ahead. */
  [Kind['noon-witch']]: {
    ...DEFAULTS,
    hp: 65,
    speed: 4.6,
    distance: 6,
    pattern: [
      fan(4, 0.4, { ...SICKLE, motion: Motion.loop, speed: 6, range: 8, pause: 1.1 }),
      { ...NEEDLE, pause: 1.1 },
    ],
  },
  /** Bursts with sparks in all directions. */
  [Kind['ember-skull']]: {
    ...DEFAULTS,
    hp: 50,
    speed: 5,
    distance: 3,
    pattern: [ring(8, { ...SPARK, damage: 11, pause: 1.8 })],
  },
  /** Three breaths of fire, each wider than the last. */
  [Kind.zmey]: {
    ...ELITE,
    hp: 400,
    speed: 4.8,
    distance: 5,
    pattern: [
      fan(3, 0.15, { ...FLAME, pause: 0.5 }),
      fan(5, 0.18, { ...FLAME, pause: 0.5 }),
      fan(7, 0.2, { ...FLAME, pause: 1.8 }),
    ],
  },

  // Blacklands
  /** Charges at the player and stamps its hooves. */
  [Kind.bies]: {
    ...DEFAULTS,
    hp: 100,
    speed: 5,
    distance: 3,
    pattern: [
      fan(3, 0.25, { ...HORN, pause: 1 }),
      fan(3, 0.25, { ...HORN, pause: 1 }),
      ring(8, { look: Look.spark, motion: Motion.heave }),
    ],
  },
  /** Quick pairs of fast projectiles. */
  [Kind.mora]: {
    ...DEFAULTS,
    hp: 60,
    distance: 6,
    pattern: [
      { ...NEEDLE, pause: 0.4 },
      { ...NEEDLE, pause: 1.5 },
    ],
  },
  /** Its fans leave little room to dodge. */
  [Kind.likho]: {
    ...DEFAULTS,
    hp: 80,
    speed: 4.4,
    distance: 5,
    pattern: [
      fan(5, 0.22, { ...EYE, damage: 9, pause: 1.5 }),
      fan(4, 0.22, { ...EYE, damage: 9, pause: 1.5 }),
    ],
  },
  /** Everything at once: aimed volleys between two rings. */
  [Kind.koshchei]: {
    ...ELITE,
    hp: 450,
    speed: 4.6,
    distance: 5,
    pattern: [
      ring(12, { look: Look.bone, motion: Motion.cross, range: 8, pause: 0.8 }),
      fan(3, 0.15, { look: Look.skull, speed: 9, range: 8, pause: 0.6 }),
      fan(3, 0.15, { look: Look.skull, speed: 9, range: 8, pause: 0.8 }),
      ring(16, { look: Look.skull, motion: Motion.boomerang, speed: 6, range: 8, pause: 1.8 }),
    ],
  },

  // Groups
  /** Swipes with both arms and then stamps. */
  [Kind['great-ghoul']]: {
    ...LEADER,
    hp: 230,
    speed: 3.8,
    distance: 2.5,
    pattern: [
      fan(3, 0.4, { ...BONE, range: 5, damage: 16, pause: 1.4 }),
      fan(3, 0.4, { ...BONE, range: 5, damage: 16, pause: 1.4 }),
      ring(8, { ...BONE, range: 5 }),
    ],
  },
  [Kind['lesser-ghoul']]: {
    ...MINION,
    hp: 35,
    speed: 4.6,
    distance: 1.5,
    pattern: [{ ...DROPLET, ...BONE, speed: 8, range: 3.5, damage: 7, pause: 1.4 }],
  },
  /** Two bites and a howl. */
  [Kind['great-wolf']]: {
    ...LEADER,
    hp: 180,
    distance: 2,
    pattern: [
      fan(2, 0.2, { ...FANG, speed: 9, range: 4.5, damage: 14, pause: 0.8 }),
      fan(2, 0.2, { ...FANG, speed: 9, range: 4.5, damage: 14, pause: 1.2 }),
      fan(5, 0.35, { ...FANG, range: 6, pause: 1.6 }),
    ],
  },
  [Kind['lesser-wolf']]: {
    ...MINION,
    hp: 28,
    distance: 1.5,
    pattern: [{ ...DROPLET, ...FANG, speed: 9, range: 3.5, damage: 6, pause: 1.1 }],
  },
  /** Spits even wider than its young, and then all around. */
  [Kind['great-toad']]: {
    ...LEADER,
    hp: 300,
    speed: 2.8,
    distance: 3,
    pattern: [
      fan(5, 0.35, { ...BUBBLE, damage: 14, pause: 1.6 }),
      fan(5, 0.35, { ...BUBBLE, damage: 14, pause: 1.6 }),
      ring(10, { ...BUBBLE, speed: 4 }),
    ],
  },
  [Kind['lesser-toad']]: {
    ...MINION,
    hp: 45,
    speed: 3.6,
    distance: 3,
    pattern: [{ ...DROPLET, ...BUBBLE, range: 6, damage: 7, pause: 1.5 }],
  },
  /** Bursts twice and then breathes fire straight ahead. */
  [Kind['great-ember-skull']]: {
    ...LEADER,
    hp: 210,
    speed: 4.6,
    distance: 4,
    pattern: [
      ring(12, { ...SPARK, damage: 13, pause: 1.2 }),
      ring(12, { ...SPARK, damage: 13, pause: 1.2 }),
      fan(3, 0.15, { ...FLAME, speed: 9, damage: 14, pause: 1.4 }),
    ],
  },
  [Kind['lesser-ember-skull']]: {
    ...MINION,
    hp: 26,
    speed: 5,
    distance: 3,
    pattern: [ring(4, { ...SPARK, range: 6, damage: 7, pause: 1.8 })],
  },
  /** Charges like the lesser ones, but takes up the whole path. */
  [Kind['great-bies']]: {
    ...LEADER,
    hp: 290,
    speed: 4.8,
    distance: 3,
    pattern: [
      fan(5, 0.25, { ...HORN, damage: 14, pause: 1.1 }),
      fan(5, 0.25, { ...HORN, damage: 14, pause: 1.1 }),
      ring(12, { look: Look.spark, motion: Motion.heave, damage: 14 }),
    ],
  },
  [Kind['lesser-bies']]: {
    ...MINION,
    hp: 40,
    speed: 5,
    distance: 2,
    pattern: [{ ...DROPLET, ...HORN, speed: 8, range: 5, damage: 7, pause: 1.2 }],
  },
};
