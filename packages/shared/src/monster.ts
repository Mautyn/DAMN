import type { SetId } from './itemModels.js';
import { HIT_RADIUS, Look, Motion, type Volley } from './projectile.js';
import { Kind } from './protocol.js';

/** One attack of a pattern. The middle of the volley flies towards the target. */
export interface Attack extends Volley {
  /** Seconds until the next attack. */
  pause: number;
  /** Turns the volley by this angle, in radians. */
  turn?: number;
  /** Flies in the same direction wherever the target is. Together with `turn` it makes spirals. */
  fixed?: boolean;
  /**
   * Only for bosses: runs through the target to the end of the arena first, and makes the volley
   * where it stops. This is the damage to whoever is in the way.
   */
  charge?: number;
}

/** Seconds for which the lane of a charge can be seen before it, enough to walk out of it. */
export const CHARGE_WARNING = 0.9;
/** Tiles per second. */
export const CHARGE_SPEED = 18;
/** From the middle of the lane to its edge, in tiles. */
export const CHARGE_WIDTH = 1.4;

/**
 * Decides what a monster drops and how much XP it gives. A leader and its minions live together as
 * a group, a miniboss lives in a lair, and a mighty monster walks alone in the hardest zone.
 */
export type MonsterRank =
  'regular' | 'elite' | 'miniboss' | 'boss' | 'leader' | 'minion' | 'mighty';

/** How hard a boss or a miniboss is among all of them. Decides which elixirs it drops. */
export type Difficulty = 'easy' | 'hard' | 'deadly';

/** Another way of fighting, for a monster that is hurt. */
export interface Phase {
  /** Starts when this part of the full HP is left. */
  below: number;
  pattern: Attack[];
  /** Whether the monster stands still during it, so that its pattern is easy to read. */
  stands?: boolean;
  /** Whether it walks back to its home first, and attacks from there also those it cannot see. */
  central?: boolean;
  /** Only for bosses: which parts of the arena are under water, one after another. */
  flood?: Flood;
  /** Only for bosses: what bursts out of the wells in the floor of the arena. */
  wells?: Wells;
  /** Only for bosses: who comes to help when the phase starts. */
  summons?: { kind: MonsterKind; count: number };
}

/** A part of an arena: a half, everything by the walls or everything but that. */
export type FloodArea = 'left' | 'right' | 'top' | 'bottom' | 'edge' | 'middle';

/** Before every part of it there is a warning of `FLOOD_WARNING` seconds. */
export interface Flood {
  areas: FloodArea[];
  /** Seconds under water. */
  wet: number;
  /** Seconds without water before the next warning. */
  dry: number;
}
/** Seconds between the first sign of water and the flood, enough to walk out of any part. */
export const FLOOD_WARNING = 1.8;
/** The part of the full HP that deep water takes each second. Defence does not help. */
export const FLOOD_DAMAGE = 0.12;

/** The wells of an arena wake up again and again, `WELL_WARNING` seconds before they erupt. */
export interface Wells {
  /** How many erupt at the same time. */
  count: number;
  /** Fired from each of them. Its `pause` is the time in seconds until the next warning. */
  eruption: Attack;
  /** Whether the boss leaps out of the first of them and starts its pattern again there. */
  leaps?: boolean;
}
/** Seconds between the first light in a well and its eruption, enough to step away. */
export const WELL_WARNING = 1.5;

/** Everything that makes one kind of monster different from another. Distances are in tiles. */
export interface Species {
  rank: MonsterRank;
  /** Shown above its health bar in the panel. Only bosses have one. */
  name?: string;
  /** Every boss and miniboss needs one, and nobody else has any. */
  difficulty?: Difficulty;
  /** The set of collector items that only this boss drops. */
  set?: SetId;
  /** How close to its middle a projectile has to pass. `HIT_RADIUS` unless it is big. */
  radius?: number;
  /** The designed HP, before `monsterHp` scales it with the level and the rank. */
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
  /** What comes instead of `pattern` later in the fight, the one with the least HP last. */
  phases?: Phase[];
}

/** How much HP a boss gains for every player in the arena after the first one. */
export const BOSS_HP_PER_PLAYER = 0.7;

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
/** Sees its whole lair, but does not go far from it. */
const MINIBOSS = {
  ...DEFAULTS,
  rank: 'miniboss',
  detection: 10,
  giveUp: 15,
  leash: 13,
} as const;
const LEADER = { ...DEFAULTS, rank: 'leader', detection: 9 } as const;
const MIGHTY = { ...DEFAULTS, rank: 'mighty', detection: 9 } as const;
const MINION = { ...DEFAULTS, rank: 'minion' } as const;

/** Sees its whole arena, so nobody there is safe from it. */
const BOSS = {
  ...DEFAULTS,
  rank: 'boss',
  detection: 12,
  giveUp: 24,
  leash: 24,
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

/** A turn of this many degrees. */
const degrees = (angle: number) => (angle * Math.PI) / 180;
/** Arms that turn a little with every attack, and then a pause to breathe. */
const spiral = (arms: number, steps: number, step: number, changes: Partial<Attack> = {}) =>
  Array.from({ length: steps }, (_, i) =>
    ring(arms, {
      fixed: true,
      turn: degrees(step * i),
      range: 9,
      pause: i === steps - 1 ? 1.6 : 0.25,
      ...changes,
    }),
  );
/** A ring with a hole, this many degrees to the side of the target. */
const holedRing = (hole: number, changes: Partial<Attack> = {}) =>
  fan(15, degrees(20), {
    look: Look.spark,
    speed: 4.5,
    range: 9,
    pause: 1.5,
    turn: degrees(180 + hole),
    ...changes,
  });
/** The same attack a few times in a row, like a column. */
const burst = (attack: Attack, times: number, pause: number) =>
  Array.from({ length: times }, (_, i) => ({
    ...attack,
    pause: i === times - 1 ? pause : 0.15,
  }));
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
const SLIME = { look: Look.slime, motion: Motion.settle } as const;
const SPARK = { look: Look.spark, motion: Motion.swirl } as const;
const SICKLE = { look: Look.sickle } as const;
const THORN = { look: Look.thorn } as const;
const TRIDENT = { look: Look.trident, motion: Motion.dart, speed: 9 } as const;
const FLAME = { look: Look.flame, motion: Motion.heave, speed: 8, range: 8 } as const;
const HORN = { look: Look.horn } as const;
const EYE = { look: Look.eye, motion: Motion.snake } as const;

/** The arms of water around the Drowner King. The way out turns with them. */
const whirlpool = (arms: number, steps: number, step: number) =>
  spiral(arms, steps, step, { look: Look.droplet, speed: 4.5, range: 12, damage: 9, pause: 0.3 });
/** A thick wave in all directions with one hole, this many degrees to the side of the target. */
const deluge = (hole: number, pause = 0.9) =>
  fan(21, degrees(15), {
    look: Look.bubble,
    speed: 4.5,
    range: 12,
    damage: 9,
    pause,
    turn: degrees(180 + hole),
  });

/** The two weapons of the Striga Mother: claws that close and feathers. */
const TALON = {
  look: Look.claw,
  motion: Motion.cross,
  speed: 5,
  range: 12,
  damage: 7,
} as const;
const PLUME = { look: Look.feather, speed: 4.5, range: 12, damage: 7 } as const;
/** A charge that ends with a volley. */
const charge = (volley: Attack): Attack => ({ ...volley, charge: 18 });
/** Feathers from the wings of the Striga Mother, in arms that turn. */
const plumage = (arms: number, steps: number, step: number, changes: Partial<Attack> = {}) =>
  spiral(arms, steps, step, { ...PLUME, pause: 0.3, ...changes });

/** Everything the Bies of the Well throws crosses its whole arena. */
const HURL = { range: 12, damage: 12 } as const;
/** Two fans at once. The slower one flies through the gaps of the other. */
const horns = (speed: number, pause: number) => [
  fan(7, degrees(20), { ...HURL, ...HORN, speed, pause: 0.05 }),
  fan(8, degrees(20), { ...HURL, ...HORN, speed: speed - 1.5, pause }),
];
/**
 * What bursts out of a well, the same every time, so that the gaps can be learnt. Weak, because all
 * of it hits whoever is still standing there.
 */
const eruption = (projectiles: number, look: Look, pause: number) =>
  ring(projectiles, { ...HURL, look, damage: 6, fixed: true, speed: 4.5, pause });
/** A thick ring of skulls with one hole, this many degrees to the side of the target. */
const skullWall = (hole: number, pause = 1) =>
  fan(21, degrees(15), {
    ...HURL,
    look: Look.skull,
    speed: 4.5,
    pause,
    turn: degrees(180 + hole),
  });

/** The fire of the Firebird, which crosses its whole arena. */
const BLAZE = { look: Look.flame, speed: 5, range: 12, damage: 8 } as const;

export type MonsterKind = Exclude<Kind, typeof Kind.player>;
export type MonsterName = Exclude<keyof typeof Kind, 'player'>;
/** Has no entry for players. */
export const MONSTER_NAMES: ReadonlyMap<Kind, MonsterName> = new Map(
  Object.entries(Kind).flatMap(([name, kind]) =>
    kind === Kind.player ? [] : [[kind, name as MonsterName]],
  ),
);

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
    hp: 90,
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
    pattern: [fan(3, 0.15, { look: Look.beak, motion: Motion.weave, pause: 1.4 })],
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
    hp: 95,
    speed: 3,
    distance: 3,
    pattern: [fan(4, 0.4, { ...SLIME, range: 6, pause: 1.7 })],
  },
  /** Thrusts its trident three times and then makes a wave. */
  [Kind.vodyanoy]: {
    ...ELITE,
    hp: 380,
    speed: 3.6,
    distance: 4,
    pattern: [
      fan(3, 0.3, { ...TRIDENT, pause: 0.6 }),
      fan(3, 0.3, { ...TRIDENT, pause: 0.6 }),
      fan(3, 0.3, { ...TRIDENT, pause: 1.2 }),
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
  /** Throws sickles that come back, and then a ray of sun straight ahead. */
  [Kind['noon-witch']]: {
    ...DEFAULTS,
    hp: 65,
    speed: 4.6,
    distance: 6,
    pattern: [
      fan(4, 0.4, { ...SICKLE, motion: Motion.loop, speed: 6, range: 8, pause: 1.1 }),
      { ...NEEDLE, look: Look.ray, pause: 1.1 },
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
      fan(3, 0.3, { ...FLAME, damage: 10, pause: 0.8 }),
      fan(5, 0.3, { ...FLAME, damage: 10, pause: 0.8 }),
      fan(7, 0.3, { ...FLAME, damage: 10, pause: 2.2 }),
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
      ring(12, { look: Look.bone, motion: Motion.cross, range: 8, damage: 10, pause: 1.1 }),
      fan(3, 0.3, { look: Look.skull, speed: 9, range: 8, damage: 10, pause: 0.8 }),
      fan(3, 0.3, { look: Look.skull, speed: 9, range: 8, damage: 10, pause: 1.1 }),
      ring(16, {
        look: Look.skull,
        motion: Motion.boomerang,
        speed: 6,
        range: 8,
        damage: 10,
        pause: 2.2,
      }),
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
      fan(5, 0.35, { ...SLIME, damage: 12, pause: 1.6 }),
      fan(5, 0.35, { ...SLIME, damage: 12, pause: 1.6 }),
      ring(10, { ...SLIME, speed: 4 }),
    ],
  },
  [Kind['lesser-toad']]: {
    ...MINION,
    hp: 45,
    speed: 3.6,
    distance: 3,
    pattern: [{ ...DROPLET, ...SLIME, range: 6, damage: 7, pause: 1.5 }],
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
      fan(3, 0.3, { ...FLAME, speed: 9, damage: 14, pause: 1.4 }),
    ],
  },
  [Kind['lesser-ember-skull']]: {
    ...MINION,
    hp: 26,
    speed: 5,
    distance: 3,
    pattern: [ring(4, { ...SPARK, range: 6, damage: 7, pause: 1.8 })],
  },

  // Mighty monsters of the Blacklands
  /** Charges like the small ones, but takes up the whole path. */
  [Kind['great-bies']]: {
    ...MIGHTY,
    hp: 150,
    speed: 4.8,
    distance: 3,
    pattern: [
      fan(5, 0.3, { ...HORN, damage: 12, pause: 1.3 }),
      fan(5, 0.3, { ...HORN, damage: 12, pause: 1.3 }),
      ring(12, { look: Look.spark, motion: Motion.heave, damage: 12 }),
    ],
  },
  /** Three quick needles, again a little later, and a scream all around. */
  [Kind['great-mora']]: {
    ...MIGHTY,
    hp: 115,
    distance: 6,
    pattern: [
      fan(3, 0.3, { ...NEEDLE, pause: 0.5 }),
      fan(3, 0.3, { ...NEEDLE, pause: 1.4 }),
      ring(10, { look: Look.needle, motion: Motion.swirl, range: 8, pause: 1.8 }),
    ],
  },
  /** Wide fans that wave, the second through the gaps of the first, and then eyes all around. */
  [Kind['great-likho']]: {
    ...MIGHTY,
    hp: 135,
    speed: 4.4,
    distance: 5,
    pattern: [
      fan(7, 0.25, { ...EYE, damage: 10, pause: 1.3 }),
      fan(6, 0.25, { ...EYE, damage: 10, pause: 1.5 }),
      ring(12, { ...EYE, damage: 10, pause: 1.8 }),
    ],
  },

  // Sunken Crypt, the servants of the vodyanoy
  /** Two quick thrusts of its trident, and then a wide one. */
  [Kind['drowned-knight']]: {
    ...DEFAULTS,
    hp: 85,
    speed: 4,
    distance: 3,
    pattern: [
      { ...DROPLET, ...TRIDENT, pause: 0.5 },
      { ...DROPLET, ...TRIDENT, pause: 1.1 },
      fan(3, 0.35, { ...TRIDENT, speed: 7, damage: 11, pause: 1.6 }),
    ],
  },
  /** Crawls up and sucks from close by. */
  [Kind.leech]: {
    ...DEFAULTS,
    hp: 65,
    speed: 4.8,
    distance: 1.5,
    pattern: [
      { ...DROPLET, ...FANG, speed: 8, range: 3.5, damage: 9, pause: 0.5 },
      { ...DROPLET, ...FANG, speed: 8, range: 3.5, damage: 9, pause: 1.1 },
    ],
  },
  /** Keeps away and sings. Its waves sway from side to side. */
  [Kind.rusalka]: {
    ...DEFAULTS,
    hp: 60,
    speed: 4.8,
    distance: 5.5,
    pattern: [
      fan(3, 0.3, { motion: Motion.weave, speed: 5, range: 8, damage: 11, pause: 1.3 }),
      fan(2, 0.3, { motion: Motion.weave, speed: 5, range: 8, damage: 11, pause: 1.3 }),
    ],
  },
  /** Spits twice through the gaps of the first wave, and then splashes all around. */
  [Kind.catfish]: {
    ...ELITE,
    hp: 380,
    speed: 3.6,
    distance: 3.5,
    pattern: [
      fan(6, 0.35, { look: Look.bubble, motion: Motion.settle, range: 8, pause: 1 }),
      fan(5, 0.35, { look: Look.bubble, motion: Motion.settle, range: 8, pause: 1.3 }),
      ring(14, { motion: Motion.swirl, speed: 4.5, pause: 1.8 }),
    ],
  },

  // Striga's Nest, those who live with the strigas
  /** Flutters around and bites from close by. */
  [Kind.bat]: {
    ...DEFAULTS,
    hp: 50,
    distance: 2.5,
    pattern: [{ ...DROPLET, ...FANG, motion: Motion.snake, range: 5, damage: 10, pause: 0.7 }],
  },
  /** Three feathers one after another, and then a spread wing. */
  [Kind.strix]: {
    ...DEFAULTS,
    hp: 65,
    speed: 4.8,
    distance: 5.5,
    pattern: [
      { ...FEATHER, range: 8, pause: 0.3 },
      { ...FEATHER, range: 8, pause: 0.3 },
      { ...FEATHER, range: 8, pause: 1.1 },
      fan(4, 0.35, { ...FEATHER, range: 8, pause: 1.6 }),
    ],
  },
  /** Slow, and swings its bone hard. */
  [Kind.thrall]: {
    ...DEFAULTS,
    hp: 95,
    speed: 3.8,
    distance: 2,
    pattern: [fan(3, 0.45, { ...BONE, range: 5, damage: 13, pause: 1.5 })],
  },
  /** The claws of a striga, wider, and feathers like those of the Striga Mother. */
  [Kind['elder-striga']]: {
    ...ELITE,
    hp: 400,
    speed: 4.8,
    distance: 3,
    pattern: [
      fan(4, 0.35, { look: Look.claw, motion: Motion.cross, range: 6, damage: 11, pause: 0.9 }),
      fan(4, 0.35, { look: Look.claw, motion: Motion.cross, range: 6, damage: 11, pause: 1.1 }),
      ring(14, { look: Look.feather, motion: Motion.swirl, damage: 10, range: 8, pause: 1.9 }),
    ],
  },

  // Bottom of the Well, the court of the bieses
  /** Juggles sparks: a few at the player, then a few all around. */
  [Kind.imp]: {
    ...DEFAULTS,
    hp: 60,
    distance: 4.5,
    pattern: [
      fan(3, 0.3, { look: Look.spark, speed: 7, range: 7, damage: 10, pause: 1 }),
      ring(6, { ...SPARK, damage: 10, pause: 1.6 }),
    ],
  },
  /** Runs up and breathes fire. */
  [Kind.hellhound]: {
    ...DEFAULTS,
    hp: 80,
    distance: 2,
    pattern: [
      fan(2, 0.25, { ...FLAME, range: 4.5, damage: 10, pause: 0.8 }),
      fan(3, 0.35, { ...FLAME, range: 4.5, damage: 10, pause: 1.3 }),
    ],
  },
  /** Throws up the bones that it dug out. They come back. */
  [Kind['cursed-digger']]: {
    ...DEFAULTS,
    hp: 95,
    speed: 4,
    distance: 4,
    pattern: [
      fan(3, 0.4, {
        look: Look.bone,
        motion: Motion.boomerang,
        speed: 6,
        range: 7,
        damage: 11,
        pause: 1.7,
      }),
    ],
  },
  /** The horns of a bies in two layers, and a ring of the skulls it is chained to. */
  [Kind['chained-bies']]: {
    ...ELITE,
    hp: 450,
    speed: 4.2,
    distance: 4,
    pattern: [
      fan(5, 0.35, { ...HORN, range: 8, damage: 11, pause: 0.9 }),
      fan(6, 0.35, { ...HORN, range: 8, damage: 11, pause: 1.2 }),
      ring(14, {
        look: Look.skull,
        motion: Motion.boomerang,
        speed: 5.5,
        range: 8,
        damage: 10,
        pause: 2.1,
      }),
    ],
  },

  // Minibosses, one for the lairs of each zone
  /** Crosses that turn by half a step, so the way out is always the same. */
  [Kind.upir]: {
    ...MINIBOSS,
    difficulty: 'easy',
    hp: 800,
    speed: 3.8,
    distance: 3,
    pattern: [
      fan(3, 0.35, { look: Look.fang, pause: 0.9 }),
      fan(3, 0.35, { look: Look.fang, pause: 1.2 }),
      ring(8, { look: Look.fang, motion: Motion.swirl, pause: 1.8 }),
    ],
    phases: [
      {
        below: 0.5,
        stands: true,
        pattern: [
          ring(4, { look: Look.bone, fixed: true, range: 9, pause: 0.5 }),
          ring(4, { look: Look.bone, fixed: true, range: 9, pause: 0.5 }),
          ring(4, { look: Look.bone, fixed: true, range: 9, pause: 0.5, turn: degrees(45) }),
          ring(4, { look: Look.bone, fixed: true, range: 9, pause: 0.8, turn: degrees(45) }),
          { ...DROPLET, look: Look.fang, range: 9, pause: 1 },
        ],
      },
    ],
  },
  /** Claws from up close, and a howl when it is nearly dead. */
  [Kind.werewolf]: {
    ...MINIBOSS,
    difficulty: 'easy',
    hp: 750,
    speed: 5,
    distance: 2,
    pattern: [
      fan(3, 0.3, { look: Look.claw, speed: 9, damage: 10, range: 4, pause: 0.6 }),
      fan(3, 0.3, { look: Look.claw, speed: 9, damage: 10, range: 4, pause: 1.1 }),
      ring(10, { look: Look.fang, pause: 1.5 }),
    ],
    phases: [
      {
        below: 0.6,
        pattern: [
          fan(3, 0.3, { look: Look.claw, speed: 9, damage: 10, range: 5, pause: 0.5 }),
          fan(5, 0.3, { look: Look.claw, speed: 8, damage: 10, range: 5, pause: 0.9 }),
          ring(12, { look: Look.fang, motion: Motion.swirl, range: 8, pause: 1.4 }),
        ],
      },
      {
        below: 0.25,
        stands: true,
        pattern: [
          ring(12, { look: Look.fang, fixed: true, range: 9, pause: 0.8 }),
          ring(12, { look: Look.fang, fixed: true, range: 9, pause: 0.8, turn: degrees(15) }),
          ring(12, { look: Look.fang, fixed: true, range: 9, pause: 1.8 }),
        ],
      },
    ],
  },
  /** Slow blobs of slime to walk between, then spirals one way and the other. */
  [Kind['bog-hag']]: {
    ...MINIBOSS,
    difficulty: 'hard',
    hp: 850,
    speed: 3.6,
    distance: 5,
    pattern: [
      fan(5, 0.35, { look: Look.slime, speed: 4, range: 9, pause: 0.8 }),
      fan(4, 0.35, { look: Look.slime, speed: 4, range: 9, pause: 0.8 }),
      { ...DROPLET, look: Look.skull, speed: 9, range: 9, pause: 1.2 },
    ],
    phases: [
      { below: 0.65, stands: true, pattern: spiral(3, 12, 14, { look: Look.slime }) },
      {
        below: 0.3,
        stands: true,
        pattern: [
          ...spiral(4, 10, 14, { look: Look.slime }),
          ...spiral(4, 10, -14, { look: Look.wisp }),
        ],
      },
    ],
  },
  /** Every blow of its hammer leaves one hole to stand in. */
  [Kind['ash-smith']]: {
    ...MINIBOSS,
    difficulty: 'hard',
    hp: 620,
    speed: 3.8,
    distance: 4,
    pattern: [holedRing(0), holedRing(35), holedRing(-35, { pause: 2 })],
    phases: [
      {
        below: 0.65,
        pattern: [
          ...burst(
            { ...DROPLET, look: Look.flame, motion: Motion.dart, speed: 9, range: 9 },
            4,
            0.7,
          ),
          ...burst(
            fan(2, 0.5, { look: Look.flame, motion: Motion.dart, speed: 9, range: 9 }),
            4,
            1.2,
          ),
        ],
      },
      {
        below: 0.3,
        stands: true,
        pattern: [
          holedRing(0, { pause: 1 }),
          holedRing(40, { pause: 1 }),
          holedRing(0, { pause: 1 }),
          holedRing(-40, { pause: 1.2 }),
          ...burst(
            { ...DROPLET, look: Look.flame, motion: Motion.dart, speed: 9, range: 9 },
            3,
            1.2,
          ),
        ],
      },
    ],
  },
  /** A cross that turns like the arms of a mill, then everything it has. */
  [Kind['bone-priest']]: {
    ...MINIBOSS,
    difficulty: 'deadly',
    hp: 560,
    speed: 4,
    distance: 5,
    pattern: [
      fan(3, 0.3, { damage: 10, look: Look.skull, speed: 9, range: 9, pause: 0.6 }),
      fan(3, 0.3, { damage: 10, look: Look.skull, speed: 9, range: 9, pause: 0.9 }),
      ring(14, { damage: 10, look: Look.bone, motion: Motion.cross, range: 9, pause: 1.6 }),
    ],
    phases: [
      {
        below: 0.7,
        stands: true,
        pattern: [
          ...spiral(4, 16, 11, { damage: 10, look: Look.bone }),
          ...spiral(4, 16, -11, { damage: 10, look: Look.bone }),
        ],
      },
      {
        below: 0.35,
        stands: true,
        pattern: [
          ring(16, { damage: 10, look: Look.bone, fixed: true, speed: 4, range: 9, pause: 0.7 }),
          ring(16, {
            damage: 10,
            look: Look.bone,
            fixed: true,
            speed: 4,
            range: 9,
            pause: 0.7,
            turn: degrees(11.25),
          }),
          fan(3, 0.3, { damage: 10, look: Look.skull, speed: 9, range: 9, pause: 0.7 }),
          ...spiral(5, 10, 9, { damage: 10, look: Look.eye }),
        ],
      },
    ],
  },

  // Bosses
  /** Rolls waves over the arena, then floods it, and at last does both at once. */
  [Kind['drowner-king']]: {
    ...BOSS,
    difficulty: 'easy',
    name: 'Drowner King',
    set: 'crown',
    radius: 1.3,
    hp: 1400,
    speed: 3,
    distance: 5,
    // Waves with room between the drops, each shifted by half of it, and then a jet to run from.
    pattern: [
      fan(11, degrees(14), { look: Look.bubble, speed: 5, range: 12, damage: 9, pause: 0.9 }),
      fan(10, degrees(14), { look: Look.bubble, speed: 5, range: 12, damage: 9, pause: 0.9 }),
      fan(11, degrees(14), { look: Look.bubble, speed: 5, range: 12, damage: 9, pause: 1.1 }),
      ...burst(fan(3, degrees(9), { ...TRIDENT, range: 12, damage: 9 }), 3, 1),
      ring(18, {
        look: Look.bubble,
        motion: Motion.weave,
        speed: 4,
        range: 12,
        damage: 9,
        pause: 1.6,
      }),
    ],
    phases: [
      {
        below: 0.67,
        central: true,
        stands: true,
        flood: { areas: ['left', 'right', 'top', 'bottom'], wet: 4, dry: 1.5 },
        summons: { kind: Kind['drowned-knight'], count: 2 },
        pattern: [
          ...whirlpool(4, 14, 13),
          fan(5, degrees(12), { ...TRIDENT, speed: 7, range: 12, damage: 9, pause: 1 }),
          ...whirlpool(4, 14, -13),
          fan(5, degrees(12), { ...TRIDENT, speed: 7, range: 12, damage: 9, pause: 1 }),
        ],
      },
      {
        below: 0.33,
        central: true,
        stands: true,
        flood: { areas: ['edge', 'middle'], wet: 4, dry: 1.5 },
        pattern: [
          ...whirlpool(6, 12, 8),
          deluge(0),
          deluge(45),
          deluge(0, 1.4),
          ...whirlpool(6, 12, -8),
          deluge(0),
          deluge(-45),
          deluge(0, 1.4),
        ],
      },
    ],
  },
  /** Runs across the arena and leaves feathers and claws wherever she stops. */
  [Kind['striga-mother']]: {
    ...BOSS,
    difficulty: 'hard',
    name: 'Striga Mother',
    set: 'talons',
    radius: 1.3,
    hp: 1300,
    speed: 3.4,
    distance: 5,
    // Claws that close from both sides, and then a charge that ends with a wheel of feathers.
    pattern: [
      fan(10, degrees(14), { ...TALON, pause: 0.9 }),
      fan(10, degrees(14), { ...TALON, pause: 0.9 }),
      fan(10, degrees(14), { ...TALON, pause: 1.1 }),
      charge(ring(16, { ...PLUME, motion: Motion.swirl, pause: 1 })),
      ring(20, { ...PLUME, motion: Motion.swirl, pause: 1.4 }),
    ],
    phases: [
      {
        below: 0.67,
        central: true,
        stands: true,
        summons: { kind: Kind['lesser-striga'], count: 2 },
        pattern: [
          ...plumage(5, 12, 13),
          charge(ring(18, { ...PLUME, pause: 2 })),
          ...plumage(5, 12, -13),
          charge(ring(18, { ...PLUME, pause: 2 })),
        ],
      },
      {
        below: 0.33,
        summons: { kind: Kind['lesser-striga'], count: 2 },
        // Three charges in a row, and a lattice while she catches her breath.
        pattern: [
          charge(ring(14, { ...PLUME, pause: 0.4 })),
          charge(ring(14, { ...PLUME, pause: 0.4 })),
          charge(ring(18, { ...PLUME, pause: 1.2 })),
          ring(20, { ...TALON, pause: 1.2 }),
          ...plumage(6, 10, 8, { motion: Motion.swirl }),
        ],
      },
    ],
  },
  [Kind['lesser-striga']]: {
    ...MINION,
    hp: 30,
    distance: 2,
    pattern: [
      fan(2, 0.5, {
        look: Look.claw,
        motion: Motion.cross,
        speed: 8,
        range: 4,
        damage: 6,
        pause: 1.5,
      }),
    ],
  },
  /** Hunts, then leaps from well to well, and at last makes all the wells spit with it. */
  [Kind['well-bies']]: {
    ...BOSS,
    difficulty: 'deadly',
    name: 'Bies of the Well',
    set: 'curse',
    radius: 1.3,
    hp: 1700,
    speed: 3.4,
    distance: 4,
    // Horns in two layers, quick needles to run from, and skulls that come back.
    pattern: [
      ...horns(5.5, 0.8),
      ...horns(6, 0.8),
      ...burst(
        fan(3, degrees(12), { ...HURL, look: Look.needle, motion: Motion.dart, speed: 9 }),
        4,
        0.8,
      ),
      ...horns(5.5, 0.9),
      ring(14, {
        ...HURL,
        look: Look.skull,
        motion: Motion.boomerang,
        speed: 5.5,
        range: 9,
        pause: 1.4,
      }),
      ring(14, { ...HURL, look: Look.spark, motion: Motion.swirl, speed: 5, pause: 1.6 }),
    ],
    phases: [
      {
        below: 0.67,
        stands: true,
        wells: { count: 2, leaps: true, eruption: eruption(18, Look.flame, 4) },
        pattern: [
          ...spiral(6, 10, 9, { ...HURL, look: Look.eye, speed: 4.5, pause: 0.28 }),
          ...horns(6.5, 0.8),
          ring(18, { ...HURL, look: Look.bone, motion: Motion.swirl, speed: 5, pause: 1.6 }),
        ],
      },
      {
        below: 0.33,
        central: true,
        stands: true,
        wells: { count: 3, eruption: eruption(16, Look.flame, 1.2) },
        pattern: [
          ...spiral(7, 12, 8, { ...HURL, look: Look.eye, speed: 4.5, pause: 0.3 }),
          skullWall(0),
          skullWall(40, 1.4),
          ...spiral(7, 12, -8, { ...HURL, look: Look.eye, speed: 4.5, pause: 0.3 }),
          skullWall(0),
          skullWall(-40, 1.4),
          ring(18, { ...HURL, look: Look.bone, motion: Motion.cross, speed: 4.5, pause: 1.6 }),
        ],
      },
    ],
  },

  // Secret bosses, see `Secret` in dungeon.ts. Harder than the boss of the same dungeon.
  /** Sweeps with its tail, dives through the arena, and at last burns in all directions. */
  [Kind.firebird]: {
    ...BOSS,
    difficulty: 'deadly',
    name: 'Firebird',
    radius: 1.3,
    hp: 1500,
    speed: 3.8,
    distance: 5,
    // A tail that opens and closes, a dive, and sparks that swirl away from where it lands.
    pattern: [
      fan(9, degrees(13), { ...BLAZE, pause: 0.7 }),
      fan(10, degrees(13), { ...BLAZE, pause: 0.7 }),
      fan(5, degrees(8), { ...BLAZE, look: Look.feather, speed: 8, pause: 1 }),
      charge(ring(16, { ...BLAZE, look: Look.spark, motion: Motion.swirl, pause: 1 })),
      ring(20, { ...BLAZE, motion: Motion.cross, pause: 1.3 }),
    ],
    phases: [
      {
        below: 0.67,
        central: true,
        stands: true,
        // Two tails that turn against each other, with a dive after each.
        pattern: [
          ...spiral(5, 12, 11, { ...BLAZE, pause: 0.28 }),
          charge(ring(18, { ...BLAZE, look: Look.feather, pause: 1.8 })),
          ...spiral(5, 12, -11, { ...BLAZE, look: Look.ray, pause: 0.28 }),
          charge(ring(18, { ...BLAZE, look: Look.feather, pause: 1.8 })),
        ],
      },
      {
        below: 0.33,
        summons: { kind: Kind['lesser-ember-skull'], count: 3 },
        pattern: [
          charge(ring(14, { ...BLAZE, pause: 0.4 })),
          charge(ring(14, { ...BLAZE, look: Look.ray, pause: 0.4 })),
          charge(ring(18, { ...BLAZE, pause: 1.1 })),
          ...spiral(6, 10, 9, { ...BLAZE, motion: Motion.swirl, pause: 0.3 }),
          ring(22, { ...BLAZE, look: Look.spark, motion: Motion.cross, pause: 1.3 }),
        ],
      },
    ],
  },
  /** The black god under the well: darkness with curses that come back, and wells that never sleep. */
  [Kind.chernobog]: {
    ...BOSS,
    difficulty: 'deadly',
    name: 'Chernobog',
    radius: 1.3,
    hp: 1900,
    speed: 3.2,
    distance: 3.5,
    pattern: [
      ...horns(5.5, 0.9),
      ring(14, { ...HURL, look: Look.skull, motion: Motion.weave, speed: 4.5, pause: 1.2 }),
      ...burst(fan(3, degrees(24), { ...HURL, look: Look.eye, speed: 7, damage: 8 }), 3, 1),
      ring(14, {
        ...HURL,
        look: Look.wisp,
        motion: Motion.boomerang,
        speed: 5.5,
        range: 9,
        pause: 1.5,
      }),
    ],
    phases: [
      {
        below: 0.7,
        stands: true,
        wells: { count: 2, leaps: true, eruption: eruption(16, Look.wisp, 3.5) },
        pattern: [
          ...spiral(5, 12, 10, { ...HURL, look: Look.needle, speed: 4.5, pause: 0.28 }),
          ...horns(6, 0.9),
          ...spiral(5, 12, -10, { ...HURL, look: Look.needle, speed: 4.5, pause: 0.28 }),
          ...horns(6, 0.9),
        ],
      },
      {
        below: 0.35,
        central: true,
        stands: true,
        summons: { kind: Kind.imp, count: 2 },
        wells: { count: 3, eruption: eruption(12, Look.wisp, 1.2) },
        pattern: [
          skullWall(0),
          skullWall(40),
          skullWall(0, 1.4),
          ...spiral(7, 12, 8, { ...HURL, look: Look.eye, speed: 4.5, pause: 0.3 }),
          skullWall(0),
          skullWall(-40),
          skullWall(0, 1.4),
          ...spiral(7, 12, -8, { ...HURL, look: Look.eye, speed: 4.5, pause: 0.3 }),
          ring(18, { ...HURL, look: Look.wisp, motion: Motion.cross, speed: 4.5, pause: 1.6 }),
        ],
      },
    ],
  },
};

/** How close to the middle of this kind of character a projectile has to pass, in tiles. */
export const hitRadius = (kind: Kind) =>
  kind === Kind.player ? HIT_RADIUS : (MONSTERS[kind].radius ?? HIT_RADIUS);
/** Of the biggest monster. */
export const MAX_HIT_RADIUS = Math.max(
  ...Object.values(MONSTERS).map(({ radius = HIT_RADIUS }) => radius),
);
