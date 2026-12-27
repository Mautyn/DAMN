import { degrees, DROPLET, fan, ring } from './attacks.js';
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
  /** Fired where each of these projectiles ends without hitting anyone. Only in rites. */
  bursts?: Attack;
}

/** Seconds for which the lane of a charge can be seen before it, enough to walk out of it. */
export const CHARGE_WARNING = 0.9;
/** Tiles per second. */
export const CHARGE_SPEED = 18;
/** From the middle of the lane to its edge, in tiles. */
export const CHARGE_WIDTH = 1.4;

/**
 * Seconds for which a monster shows that it is about to attack. Whoever fights from close by warns
 * for longer, because its projectiles arrive almost at once. This time is a part of the pause
 * between two attacks, and attacks that follow each other faster than that share one warning.
 */
export const WINDUP = { close: 0.35, far: 0.2, closeDistance: 3 };
/** The same for this kind of monster. Bosses have warnings of their own, or fill the arena. */
export const windupOf = ({ rank, distance }: Pick<Species, 'rank' | 'distance'>) =>
  rank === 'boss' ? 0 : distance <= WINDUP.closeDistance ? WINDUP.close : WINDUP.far;

/** From this level on, monsters of dungeons aim every other volley at where their target will be. */
export const LEADING_LEVEL = 20;

/**
 * Decides what a monster drops and how much XP it gives. A leader and its minions live together as
 * a group, a miniboss lives in a lair or in a well that overflows, and a mighty monster walks alone
 * in the hardest zone. A runaway never fights, see `treasurer.ts` of the server.
 */
export type MonsterRank =
  'regular' | 'elite' | 'miniboss' | 'boss' | 'leader' | 'minion' | 'mighty' | 'runaway';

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
  /** Attacks in the order they come, over and over. Only a runaway has none. */
  pattern: Attack[];
  /** What comes instead of `pattern` later in the fight, the one with the least HP last. */
  phases?: Phase[];
}

/** How much HP a boss gains for every player in the arena after the first one. */
export const BOSS_HP_PER_PLAYER = 0.7;

/** Below the speed of the slowest class, so that everyone can escape. A test guards it. */
export const MAX_MONSTER_SPEED = 5.8;

/**
 * How many times faster everything is than designed below. Bosses fill their arenas with
 * projectiles and need gaps that a player can use, so they are quickened less.
 */
const PACE = {
  others: { walk: 1.12, projectiles: 1.25, attacks: 1.18 },
  boss: { walk: 1.12, projectiles: 1.06, attacks: 1.04 },
};

const DEFAULTS = {
  rank: 'regular',
  speed: 5.2,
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
const HURL = { range: 12, damage: 11.5 } as const;
/** Two fans at once. The slower one flies through the gaps of the other. */
const horns = (speed: number, pause: number) => [
  fan(5, degrees(28), { ...HURL, ...HORN, speed, pause: 0.05 }),
  fan(6, degrees(28), { ...HURL, ...HORN, speed: speed - 1.5, pause }),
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

// What the bosses of the other dungeons throw. All of it crosses their arenas.
const REAP = { ...SICKLE, speed: 5, range: 12, damage: 9 } as const;
const GORGE = { look: Look.bone, speed: 5, range: 11, damage: 9 } as const;
const PUFF = { look: Look.spore, speed: 4.5, range: 11, damage: 8 } as const;
const BOUGH = { ...THORN, speed: 5, range: 12, damage: 8 } as const;
const THREAD = { look: Look.needle, speed: 5, range: 12, damage: 8 } as const;
const GLOW = { look: Look.wisp, speed: 5, range: 12, damage: 8 } as const;
const NOON = { look: Look.ray, speed: 5.5, range: 12, damage: 8 } as const;
const BREATH = { look: Look.flame, speed: 5.5, range: 12, damage: 9 } as const;
const DREAD = { look: Look.needle, speed: 5, range: 12, damage: 9 } as const;
const DEATH = { look: Look.bone, speed: 5, range: 12, damage: 10 } as const;
/** A thick ring with one hole, this many degrees to the side of the target. */
const gapped = (missile: Partial<Attack>, hole: number, pause = 1) =>
  fan(20, degrees(15), { ...missile, speed: 4.5, pause, turn: degrees(180 + hole) });
/** The left head of Zmey Gorynych, the right one and then the middle one. */
const heads = (projectiles: number, step: number, pause: number) =>
  [-32, 32, 0].map((angle, i) =>
    fan(projectiles, degrees(11), {
      ...BREATH,
      turn: degrees(angle),
      pause: i === 2 ? pause : step,
    }),
  );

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

/** Before `quicken` makes them faster. */
const DESIGNED: Record<MonsterKind, Species> = {
  // Everywhere in the Outlands
  /** Sneaks up to a player and then runs away with his sack. This is the speed of sneaking. */
  [Kind.treasurer]: {
    ...DEFAULTS,
    rank: 'runaway',
    hp: 200,
    speed: 5,
    detection: 7,
    distance: 0,
    pattern: [],
  },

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
    hp: 400,
    speed: 4.2,
    distance: 4,
    pattern: [
      fan(5, 0.35, { ...HORN, range: 8, damage: 10, pause: 0.9 }),
      fan(6, 0.35, { ...HORN, range: 8, damage: 10, pause: 1.2 }),
      ring(14, {
        look: Look.skull,
        motion: Motion.boomerang,
        speed: 5.5,
        range: 8,
        damage: 9,
        pause: 2.1,
      }),
    ],
  },

  // Harvest Barn, everyone whom the scarecrow keeps company
  /** Throws a sickle, and a second one that comes back around. */
  [Kind['straw-doll']]: {
    ...DEFAULTS,
    hp: 60,
    speed: 4.6,
    distance: 4,
    pattern: [
      { ...DROPLET, ...SICKLE, damage: 10, pause: 1 },
      fan(2, 0.4, { ...SICKLE, motion: Motion.loop, speed: 6, damage: 10, pause: 1.5 }),
    ],
  },
  /** Runs up, bites twice and catches its breath. */
  [Kind['barn-rat']]: {
    ...DEFAULTS,
    hp: 55,
    distance: 1.5,
    pattern: [
      { ...DROPLET, ...FANG, speed: 8, range: 3.5, damage: 8, pause: 0.4 },
      { ...DROPLET, ...FANG, speed: 8, range: 3.5, damage: 8, pause: 1.3 },
    ],
  },
  /** Hops about slowly and spits its light in all directions. */
  [Kind['rotten-pumpkin']]: {
    ...DEFAULTS,
    hp: 85,
    speed: 3.2,
    distance: 3.5,
    pattern: [
      ring(6, { ...SPARK, speed: 4.5, damage: 10, pause: 1.6 }),
      fan(3, 0.4, { ...FLAME, range: 6, damage: 10, pause: 1.6 }),
    ],
  },
  /** Beats with its flail all around, twice, and then straight ahead. */
  [Kind.thresher]: {
    ...ELITE,
    hp: 290,
    speed: 4.2,
    distance: 3,
    pattern: [
      ring(8, { ...SICKLE, motion: Motion.swirl, damage: 11, pause: 1 }),
      ring(8, { ...SICKLE, motion: Motion.swirl, turn: degrees(22), damage: 11, pause: 1.3 }),
      fan(5, 0.25, { ...THORN, speed: 8, damage: 11, pause: 1.6 }),
    ],
  },

  // Ghoul Warren, the kin of the ghoul
  /** Hardly crawls, but spits far. */
  [Kind['grave-worm']]: {
    ...DEFAULTS,
    hp: 80,
    speed: 2.6,
    distance: 5,
    pattern: [
      fan(3, 0.25, { ...SLIME, range: 8, damage: 10, pause: 1.3 }),
      { ...DROPLET, ...FANG, range: 8, damage: 12, pause: 1.3 },
    ],
  },
  /** A ghoul that is still quick. */
  [Kind.gnawer]: {
    ...DEFAULTS,
    hp: 60,
    speed: 5,
    distance: 1.5,
    pattern: [{ ...DROPLET, ...BONE, speed: 8, range: 3.5, damage: 11, pause: 1 }],
  },
  /** Fetches the bones that it throws. */
  [Kind['bone-hound']]: {
    ...DEFAULTS,
    hp: 60,
    distance: 3,
    pattern: [
      fan(2, 0.4, {
        look: Look.bone,
        motion: Motion.boomerang,
        speed: 7,
        range: 6,
        damage: 9,
        pause: 1.5,
      }),
    ],
  },
  /** Belches twice, and what it ate flies all around. */
  [Kind['corpse-eater']]: {
    ...ELITE,
    hp: 320,
    speed: 3.4,
    distance: 3,
    pattern: [
      fan(5, 0.35, { ...SLIME, damage: 11, pause: 1.2 }),
      fan(4, 0.35, { ...SLIME, damage: 11, pause: 1.2 }),
      ring(10, { ...BONE, damage: 11, pause: 1.9 }),
    ],
  },

  // Spore Hollow, the children of the toadstool
  /** A toadstool that can run. Its spores hang behind it. */
  [Kind.sporeling]: {
    ...DEFAULTS,
    hp: 55,
    speed: 4.8,
    distance: 3,
    pattern: [
      fan(3, 0.5, {
        look: Look.spore,
        motion: Motion.settle,
        speed: 5,
        range: 5,
        damage: 10,
        pause: 1.4,
      }),
    ],
  },
  /** Bursts, waits until it has swollen again and bursts in between. */
  [Kind.puffball]: {
    ...DEFAULTS,
    hp: 80,
    speed: 2.4,
    distance: 4,
    pattern: [
      ring(8, { look: Look.spore, motion: Motion.settle, speed: 4, damage: 11, pause: 1.9 }),
      ring(8, {
        look: Look.spore,
        motion: Motion.settle,
        speed: 4,
        damage: 11,
        turn: degrees(22),
        pause: 1.9,
      }),
    ],
  },
  /** Its horns close like tongs. */
  [Kind['rot-beetle']]: {
    ...DEFAULTS,
    hp: 95,
    speed: 3.8,
    distance: 2,
    pattern: [
      fan(2, 0.6, { ...HORN, motion: Motion.cross, range: 5, damage: 12, pause: 1.2 }),
      { ...DROPLET, ...SLIME, damage: 11, pause: 1.2 },
    ],
  },
  /** Three cuts of its sword, and then the mushroom inside shakes itself. */
  [Kind['mould-knight']]: {
    ...ELITE,
    hp: 340,
    speed: 4,
    distance: 3,
    pattern: [
      fan(3, 0.3, { look: Look.claw, motion: Motion.dart, damage: 11, pause: 0.7 }),
      fan(3, 0.3, { look: Look.claw, motion: Motion.dart, damage: 11, pause: 1.2 }),
      ring(12, { look: Look.spore, motion: Motion.swirl, speed: 4.5, damage: 11, pause: 1.9 }),
    ],
  },

  // Rootwood, everything that the leshy grew
  /** Sends thorns along the ground to both sides at once. */
  [Kind['root-crawler']]: {
    ...DEFAULTS,
    hp: 85,
    speed: 3.6,
    distance: 3,
    pattern: [
      fan(4, 0.4, { ...THORN, motion: Motion.cross, range: 6, damage: 10, pause: 1.5 }),
      { ...DROPLET, ...THORN, damage: 11, pause: 0.9 },
    ],
  },
  /** Keeps away and throws a handful at a time. */
  [Kind['acorn-sprite']]: {
    ...DEFAULTS,
    hp: 50,
    speed: 4.8,
    distance: 5.5,
    pattern: [
      ...burst({ ...DROPLET, look: Look.beak, speed: 8, range: 8, damage: 8 }, 3, 1.5),
      { ...DROPLET, look: Look.beak, motion: Motion.heave, range: 8, damage: 10, pause: 1 },
    ],
  },
  /** Bites, and leaves splinters behind. */
  [Kind['bark-wolf']]: {
    ...DEFAULTS,
    hp: 70,
    distance: 1.5,
    pattern: [
      { ...DROPLET, ...FANG, speed: 9, range: 3.5, damage: 10, pause: 0.7 },
      fan(3, 0.35, { ...THORN, range: 4.5, damage: 9, pause: 1.2 }),
    ],
  },
  /** Lowers its antlers twice, and stamps until thorns come up. */
  [Kind['thorn-stag']]: {
    ...ELITE,
    hp: 350,
    speed: 4.6,
    distance: 3.5,
    pattern: [
      fan(6, 0.25, { ...HORN, motion: Motion.dart, range: 8, damage: 11, pause: 1.2 }),
      fan(5, 0.25, { ...HORN, motion: Motion.dart, range: 8, damage: 11, pause: 1.2 }),
      ring(14, { ...THORN, motion: Motion.weave, speed: 4.5, damage: 11, pause: 1.8 }),
    ],
  },

  // Kikimora’s Loom, the household of the kikimora
  /** Quick needles, and a thread to both sides. */
  [Kind['spindle-spider']]: {
    ...DEFAULTS,
    hp: 65,
    distance: 3,
    pattern: [
      { ...NEEDLE, range: 6, damage: 10, pause: 0.7 },
      fan(2, 0.5, { ...NEEDLE, motion: Motion.cross, speed: 7, range: 6, damage: 10, pause: 1.2 }),
    ],
  },
  /** Cannot walk any farther than its thread, and struggles. */
  [Kind.cocoon]: {
    ...DEFAULTS,
    hp: 95,
    speed: 2,
    distance: 4,
    pattern: [
      ring(6, { look: Look.needle, speed: 4.5, damage: 11, pause: 1.3 }),
      ring(6, { look: Look.needle, speed: 4.5, damage: 11, turn: degrees(30), pause: 1.6 }),
    ],
  },
  /** Pecks like a kikimora, and her spindle comes back to her hand. */
  [Kind.spinner]: {
    ...DEFAULTS,
    hp: 65,
    speed: 4.6,
    distance: 5,
    pattern: [
      fan(3, 0.2, { look: Look.beak, motion: Motion.weave, damage: 11, pause: 1.2 }),
      { ...DROPLET, look: Look.needle, motion: Motion.boomerang, range: 7, pause: 1.4 },
    ],
  },
  /** Weaves a net in the air twice, and bites through it. */
  [Kind['web-widow']]: {
    ...ELITE,
    hp: 390,
    speed: 4.4,
    distance: 4,
    pattern: [
      fan(6, 0.3, { look: Look.needle, motion: Motion.cross, range: 8, damage: 10, pause: 1.1 }),
      fan(6, 0.3, { look: Look.needle, motion: Motion.cross, range: 8, damage: 10, pause: 1.1 }),
      ...burst({ ...DROPLET, ...FANG, speed: 9, range: 8, damage: 11 }, 2, 0.9),
      ring(12, { look: Look.needle, motion: Motion.swirl, damage: 10, pause: 1.8 }),
    ],
  },

  // Lantern Fen, those whom the wisps led there
  /** Floats after the player and moans. */
  [Kind['lost-soul']]: {
    ...DEFAULTS,
    hp: 60,
    speed: 4.4,
    distance: 4,
    pattern: [
      fan(2, 0.5, {
        look: Look.wisp,
        motion: Motion.snake,
        speed: 5,
        range: 8,
        damage: 11,
        pause: 1.2,
      }),
    ],
  },
  /** Slow, and strikes the mud with his staff. */
  [Kind['bog-pilgrim']]: {
    ...DEFAULTS,
    hp: 95,
    speed: 3.6,
    distance: 2.5,
    pattern: [
      fan(3, 0.4, { ...SLIME, range: 5, damage: 12, pause: 1.3 }),
      fan(3, 0.25, { look: Look.droplet, range: 5, damage: 12, pause: 1.4 }),
    ],
  },
  /** Flutters far away and shakes dust from its wings. */
  [Kind['fen-moth']]: {
    ...DEFAULTS,
    hp: 50,
    distance: 6,
    pattern: [
      fan(3, 0.35, { ...EYE, speed: 6, range: 8, damage: 10, pause: 1.3 }),
      { ...DROPLET, look: Look.wisp, range: 8, damage: 10, pause: 0.8 },
    ],
  },
  /** Two strokes of the pole that make waves, and then he lifts the lantern. */
  [Kind.ferryman]: {
    ...ELITE,
    hp: 400,
    speed: 3.8,
    distance: 4,
    pattern: [
      fan(6, 0.3, { look: Look.bubble, motion: Motion.weave, range: 8, damage: 10, pause: 1.1 }),
      fan(5, 0.3, { look: Look.bubble, motion: Motion.weave, range: 8, damage: 10, pause: 1.1 }),
      ring(12, { look: Look.wisp, motion: Motion.cross, speed: 4.5, damage: 11, pause: 1.9 }),
    ],
  },

  // Noonday Field, what grew under the eyes of the noon witch
  /** Its ears of wheat are as sharp as sickles. */
  [Kind['wheat-wraith']]: {
    ...DEFAULTS,
    hp: 70,
    speed: 4.4,
    distance: 4,
    pattern: [
      fan(4, 0.3, { ...SICKLE, motion: Motion.weave, damage: 10, pause: 1.3 }),
      { ...NEEDLE, look: Look.ray, damage: 11, pause: 1.2 },
    ],
  },
  /** Never alone for long, and never still. */
  [Kind.locust]: {
    ...DEFAULTS,
    hp: 50,
    distance: 2.5,
    pattern: [
      { ...DROPLET, look: Look.beak, motion: Motion.dart, range: 5, damage: 9, pause: 0.6 },
      fan(2, 0.4, { look: Look.beak, motion: Motion.dart, range: 5, damage: 9, pause: 1 }),
    ],
  },
  /** Swings his scythe slowly, and the embers fly on. */
  [Kind['burnt-reaper']]: {
    ...DEFAULTS,
    hp: 95,
    speed: 4,
    distance: 2.5,
    pattern: [
      fan(5, 0.3, { ...SICKLE, range: 5, damage: 12, pause: 1.3 }),
      fan(3, 0.4, { ...SPARK, speed: 6, range: 7, damage: 10, pause: 1.3 }),
    ],
  },
  /** Sickles out and back, and the last light of the day in a wheel. */
  [Kind['dusk-witch']]: {
    ...ELITE,
    hp: 400,
    speed: 4.6,
    distance: 5,
    pattern: [
      fan(6, 0.35, { ...SICKLE, motion: Motion.loop, speed: 6, range: 8, damage: 10, pause: 1.2 }),
      fan(3, 0.2, { ...NEEDLE, look: Look.ray, damage: 10, pause: 1.1 }),
      ring(14, { look: Look.ray, motion: Motion.swirl, range: 8, damage: 10, pause: 1.9 }),
    ],
  },

  // Dragon’s Hoard, the family and the visitors of the zmey
  /** Learns to breathe fire, one puff at a time. */
  [Kind.whelp]: {
    ...DEFAULTS,
    hp: 60,
    distance: 4,
    pattern: [
      { ...DROPLET, ...FLAME, damage: 11, pause: 0.7 },
      { ...DROPLET, ...FLAME, damage: 11, pause: 0.7 },
      fan(3, 0.3, { ...FLAME, damage: 10, pause: 1.4 }),
    ],
  },
  /** Shakes the embers off its back. */
  [Kind.salamander]: {
    ...DEFAULTS,
    hp: 80,
    speed: 4,
    distance: 2.5,
    pattern: [
      ring(8, { ...SPARK, damage: 10, pause: 1.3 }),
      fan(3, 0.4, { ...FLAME, range: 5, damage: 11, pause: 1.3 }),
    ],
  },
  /** Cuts twice, and raises his sword for a third blow. */
  [Kind['charred-knight']]: {
    ...DEFAULTS,
    hp: 100,
    speed: 4,
    distance: 2,
    pattern: [
      fan(2, 0.4, { look: Look.claw, speed: 8, range: 4.5, damage: 11, pause: 0.7 }),
      fan(2, 0.4, { look: Look.claw, speed: 8, range: 4.5, damage: 11, pause: 1.1 }),
      fan(4, 0.3, { ...SPARK, speed: 7, damage: 11, pause: 1.5 }),
    ],
  },
  /** Beats its wings, and breathes a wall of fire with a second one in its gaps. */
  [Kind.wyvern]: {
    ...ELITE,
    hp: 420,
    speed: 5,
    distance: 4.5,
    pattern: [
      fan(6, 0.28, { ...FLAME, damage: 10, pause: 0.9 }),
      fan(5, 0.28, { ...FLAME, damage: 10, pause: 1.3 }),
      ring(14, { look: Look.claw, motion: Motion.swirl, range: 8, damage: 10, pause: 1.9 }),
    ],
  },

  // House of Nightmares, whatever the great mora brings at night
  /** Walks straight ahead with open arms. */
  [Kind.sleepwalker]: {
    ...DEFAULTS,
    hp: 85,
    speed: 3.6,
    distance: 2.5,
    pattern: [
      fan(3, 0.4, { ...NEEDLE, speed: 6, range: 6, damage: 11, pause: 1.3 }),
      fan(2, 0.5, { look: Look.skull, motion: Motion.snake, damage: 11, pause: 1.4 }),
    ],
  },
  /** Five fingers that close. */
  [Kind['night-hand']]: {
    ...DEFAULTS,
    hp: 80,
    speed: 4.4,
    distance: 2.5,
    pattern: [
      fan(5, 0.3, { look: Look.claw, motion: Motion.cross, range: 6, damage: 10, pause: 1.4 }),
      { ...DROPLET, ...EYE, speed: 8, range: 6, damage: 11, pause: 0.9 },
    ],
  },
  /** Looks everywhere at once. */
  [Kind['dream-eater']]: {
    ...DEFAULTS,
    hp: 70,
    speed: 4.2,
    distance: 5,
    pattern: [
      fan(4, 0.3, { ...EYE, range: 8, damage: 10, pause: 1.3 }),
      ring(8, { ...EYE, speed: 5, damage: 10, pause: 1.7 }),
    ],
  },
  /** Gallops over whoever sleeps, and screams through the skull. */
  [Kind['night-mare']]: {
    ...ELITE,
    hp: 430,
    speed: 5,
    distance: 4,
    pattern: [
      fan(5, 0.25, { ...NEEDLE, damage: 10, pause: 0.9 }),
      fan(4, 0.25, { ...NEEDLE, damage: 10, pause: 1.3 }),
      ring(14, {
        look: Look.skull,
        motion: Motion.boomerang,
        speed: 6,
        range: 8,
        damage: 10,
        pause: 2.2,
      }),
    ],
  },

  // Deathless Treasury, the servants of Koshchei and the animals that hide his death
  /** Thrusts his spear three times. */
  [Kind['deathless-guard']]: {
    ...DEFAULTS,
    hp: 95,
    speed: 4.2,
    distance: 3,
    pattern: [
      ...burst({ ...DROPLET, ...TRIDENT, look: Look.bone, range: 6, damage: 9 }, 2, 0.9),
      fan(3, 0.3, { look: Look.bone, speed: 8, range: 6, damage: 11, pause: 1.4 }),
    ],
  },
  /** Leaps about, too fast for something dead. */
  [Kind['grave-hare']]: {
    ...DEFAULTS,
    hp: 60,
    distance: 3,
    pattern: [
      fan(2, 0.3, { ...FANG, motion: Motion.dart, range: 6, damage: 9, pause: 0.7 }),
      ring(6, { ...BONE, speed: 5.5, damage: 10, pause: 1.6 }),
    ],
  },
  /** Its feathers are blades. */
  [Kind['iron-duck']]: {
    ...DEFAULTS,
    hp: 75,
    speed: 4.8,
    distance: 5.5,
    pattern: [
      fan(4, 0.25, { ...FEATHER, range: 8, damage: 9, pause: 1.1 }),
      fan(3, 0.25, { ...FEATHER, range: 8, damage: 9, pause: 1.4 }),
    ],
  },
  /** Snaps shut twice, and throws its gold around. */
  [Kind.mimic]: {
    ...ELITE,
    hp: 460,
    speed: 4.4,
    distance: 3,
    pattern: [
      fan(5, 0.3, { ...FANG, speed: 8, range: 6, damage: 10, pause: 0.9 }),
      fan(6, 0.3, { ...FANG, speed: 8, range: 6, damage: 10, pause: 1.2 }),
      ring(16, { look: Look.ray, motion: Motion.heave, speed: 6, range: 8, damage: 10, pause: 2 }),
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

  // The wells that overflow
  /** The old man of the wells. Splashes, then turns the water around him, then lets it all out. */
  [Kind.studnik]: {
    ...MINIBOSS,
    // What he drops is as good as in the lairs of the zone, see `kill` in world.ts.
    difficulty: 'hard',
    hp: 1100,
    speed: 4,
    distance: 4,
    // Follows farther than those who guard a building.
    giveUp: 18,
    leash: 18,
    pattern: [
      fan(5, 0.3, { look: Look.droplet, motion: Motion.weave, range: 9, damage: 12, pause: 0.9 }),
      fan(4, 0.3, { look: Look.droplet, motion: Motion.weave, range: 9, damage: 12, pause: 0.9 }),
      ring(12, { look: Look.bubble, motion: Motion.settle, range: 9, damage: 12, pause: 1.6 }),
    ],
    phases: [
      {
        below: 0.65,
        stands: true,
        pattern: [
          ...spiral(3, 12, 13, { look: Look.droplet, damage: 12 }),
          ring(14, { look: Look.bubble, motion: Motion.cross, range: 9, damage: 12, pause: 1.4 }),
          ...spiral(3, 12, -13, { look: Look.droplet, damage: 12 }),
          ring(14, { look: Look.bubble, motion: Motion.cross, range: 9, damage: 12, pause: 1.4 }),
        ],
      },
      {
        below: 0.3,
        pattern: [
          holedRing(0, { look: Look.bubble, damage: 12, pause: 0.8 }),
          holedRing(40, { look: Look.bubble, damage: 12, pause: 0.8 }),
          holedRing(-40, { look: Look.bubble, damage: 12, pause: 1.1 }),
          ...burst(fan(3, 0.35, { look: Look.droplet, speed: 9, range: 9, damage: 12 }), 3, 1.3),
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
  /** Reaps in wide swings, calls his dolls and at last spins with his scythe held out. */
  [Kind['straw-king']]: {
    ...BOSS,
    difficulty: 'easy',
    name: 'Straw King',
    radius: 1.3,
    hp: 1200,
    speed: 3.2,
    distance: 4,
    pattern: [
      fan(7, degrees(18), { ...REAP, pause: 1 }),
      fan(6, degrees(18), { ...REAP, pause: 1.1 }),
      fan(5, degrees(20), { ...REAP, motion: Motion.loop, speed: 6, range: 9, pause: 1.6 }),
      ring(12, { ...REAP, look: Look.spark, motion: Motion.swirl, pause: 1.6 }),
    ],
    phases: [
      {
        below: 0.6,
        summons: { kind: Kind['straw-doll'], count: 2 },
        pattern: [
          ring(12, { ...REAP, motion: Motion.swirl, pause: 1.2 }),
          fan(6, degrees(18), { ...REAP, pause: 1 }),
          fan(7, degrees(18), { ...REAP, pause: 1.4 }),
        ],
      },
      {
        below: 0.3,
        central: true,
        stands: true,
        pattern: [
          ...spiral(3, 14, 14, { ...REAP, pause: 0.32 }),
          ring(14, { ...REAP, look: Look.spark, pause: 1.6 }),
          ...spiral(3, 14, -14, { ...REAP, pause: 0.32 }),
          ring(14, { ...REAP, look: Look.spark, pause: 1.6 }),
        ],
      },
    ],
  },
  /** Slow and always hungry. Throws bones, and then itself. */
  [Kind['grave-glutton']]: {
    ...BOSS,
    difficulty: 'easy',
    name: 'Grave Glutton',
    radius: 1.4,
    hp: 1200,
    speed: 2.8,
    distance: 4,
    pattern: [
      fan(5, degrees(20), { ...GORGE, motion: Motion.boomerang, range: 8, speed: 6, pause: 1.5 }),
      fan(7, degrees(16), { ...GORGE, ...SLIME, pause: 1.1 }),
      fan(6, degrees(16), { ...GORGE, ...SLIME, pause: 1.6 }),
    ],
    phases: [
      {
        below: 0.65,
        pattern: [
          { ...ring(12, { ...GORGE, pause: 1.5 }), charge: 14 },
          fan(7, degrees(16), { ...GORGE, ...SLIME, pause: 1.1 }),
          ring(12, { ...GORGE, motion: Motion.swirl, pause: 1.6 }),
        ],
      },
      {
        below: 0.3,
        summons: { kind: Kind.gnawer, count: 2 },
        pattern: [
          { ...ring(12, { ...GORGE, pause: 0.8 }), charge: 14 },
          { ...ring(12, { ...GORGE, pause: 1.8 }), charge: 14 },
          ring(14, { ...GORGE, ...SLIME, speed: 4.5, pause: 1.2 }),
          ring(14, { ...GORGE, ...SLIME, speed: 4.5, turn: degrees(13), pause: 1.8 }),
        ],
      },
    ],
  },
  /** Her spores hang in the air, and then the whole floor breathes them out. */
  [Kind['amanita-queen']]: {
    ...BOSS,
    difficulty: 'easy',
    name: 'Amanita Queen',
    radius: 1.3,
    hp: 1350,
    speed: 2.8,
    distance: 5,
    pattern: [
      ring(10, { ...PUFF, motion: Motion.settle, range: 8, pause: 1.2 }),
      fan(5, degrees(18), { ...PUFF, speed: 5.5, pause: 1 }),
      fan(4, degrees(18), { ...PUFF, speed: 5.5, pause: 1.5 }),
    ],
    phases: [
      {
        below: 0.67,
        wells: { count: 2, eruption: eruption(12, Look.spore, 2) },
        pattern: [
          fan(7, degrees(15), { ...PUFF, motion: Motion.weave, pause: 1.1 }),
          fan(6, degrees(15), { ...PUFF, motion: Motion.weave, pause: 1.1 }),
          ring(14, { ...PUFF, motion: Motion.swirl, pause: 1.8 }),
        ],
      },
      {
        below: 0.33,
        central: true,
        stands: true,
        summons: { kind: Kind.sporeling, count: 2 },
        wells: { count: 2, eruption: eruption(12, Look.spore, 3) },
        pattern: [
          ...spiral(4, 14, 12, { ...PUFF, range: 12, pause: 0.32 }),
          gapped(PUFF, 0),
          gapped(PUFF, 40, 1.6),
          ...spiral(4, 14, -12, { ...PUFF, range: 12, pause: 0.32 }),
          gapped(PUFF, 0),
          gapped(PUFF, -40, 1.6),
        ],
      },
    ],
  },
  /** Too old to walk much. His boughs reach every corner instead. */
  [Kind['elder-oak']]: {
    ...BOSS,
    difficulty: 'hard',
    name: 'Elder Oak',
    radius: 1.4,
    hp: 1350,
    speed: 2,
    distance: 5,
    pattern: [
      fan(7, degrees(17), { ...BOUGH, motion: Motion.weave, pause: 1 }),
      fan(6, degrees(17), { ...BOUGH, motion: Motion.weave, pause: 1.2 }),
      ...burst(fan(3, degrees(12), { ...BOUGH, look: Look.beak, speed: 7.5 }), 3, 1.1),
      ring(12, { ...BOUGH, motion: Motion.cross, pause: 1.7 }),
    ],
    phases: [
      {
        below: 0.67,
        central: true,
        stands: true,
        summons: { kind: Kind['acorn-sprite'], count: 2 },
        pattern: [
          ...spiral(5, 12, 11, { ...BOUGH, pause: 0.32 }),
          fan(9, degrees(12), { ...BOUGH, look: Look.beak, speed: 6, pause: 1.5 }),
          ...spiral(5, 12, -11, { ...BOUGH, pause: 0.32 }),
          fan(9, degrees(12), { ...BOUGH, look: Look.beak, speed: 6, pause: 1.5 }),
        ],
      },
      {
        below: 0.33,
        central: true,
        stands: true,
        pattern: [
          ring(18, { ...BOUGH, fixed: true, pause: 0.8 }),
          ring(18, { ...BOUGH, fixed: true, turn: degrees(10), pause: 0.8 }),
          ring(18, { ...BOUGH, fixed: true, pause: 1.2 }),
          gapped(BOUGH, 0),
          gapped(BOUGH, 45),
          gapped(BOUGH, 0, 1.6),
          ring(18, { ...BOUGH, motion: Motion.swirl, pause: 1.6 }),
        ],
      },
    ],
  },
  /** Weaves nets of needles, and runs along her threads. */
  [Kind['great-weaver']]: {
    ...BOSS,
    difficulty: 'hard',
    name: 'Great Weaver',
    radius: 1.3,
    hp: 1300,
    speed: 3.6,
    distance: 5,
    pattern: [
      fan(8, degrees(16), { ...THREAD, motion: Motion.cross, pause: 1 }),
      ...burst(fan(2, degrees(14), { ...THREAD, look: Look.beak, speed: 8 }), 3, 0.9),
      fan(8, degrees(16), { ...THREAD, motion: Motion.cross, pause: 1 }),
      ring(12, { ...THREAD, motion: Motion.weave, pause: 1.6 }),
    ],
    phases: [
      {
        below: 0.67,
        summons: { kind: Kind['spindle-spider'], count: 2 },
        pattern: [
          { ...ring(14, { ...THREAD, motion: Motion.cross, pause: 1.4 }), charge: 16 },
          fan(9, degrees(13), { ...THREAD, pause: 0.9 }),
          { ...ring(14, { ...THREAD, motion: Motion.cross, pause: 1.6 }), charge: 16 },
          ring(18, { ...THREAD, look: Look.beak, speed: 4.5, pause: 1.6 }),
        ],
      },
      {
        below: 0.33,
        central: true,
        stands: true,
        pattern: [
          ...spiral(6, 10, 10, { ...THREAD, speed: 4.5, pause: 0.32 }),
          ring(20, { ...THREAD, motion: Motion.cross, speed: 4.5, pause: 1.4 }),
          ...spiral(6, 10, -10, { ...THREAD, speed: 4.5, pause: 0.32 }),
          ring(20, { ...THREAD, motion: Motion.cross, speed: 4.5, pause: 1.4 }),
        ],
      },
    ],
  },
  /** Wherever his light does not reach, the fen rises. */
  [Kind['lantern-keeper']]: {
    ...BOSS,
    difficulty: 'hard',
    name: 'Lantern Keeper',
    radius: 1.3,
    hp: 1350,
    speed: 3,
    distance: 5,
    pattern: [
      fan(6, degrees(19), { ...GLOW, motion: Motion.snake, pause: 1.2 }),
      ...burst(fan(3, degrees(11), { ...GLOW, look: Look.flame, speed: 7.5 }), 3, 1),
      ring(12, { ...GLOW, motion: Motion.swirl, pause: 1.6 }),
    ],
    phases: [
      {
        below: 0.67,
        central: true,
        stands: true,
        flood: { areas: ['top', 'left', 'bottom', 'right'], wet: 3.5, dry: 1.8 },
        pattern: [
          ...spiral(4, 14, 13, { ...GLOW, speed: 4.5, pause: 0.32 }),
          fan(7, degrees(14), { ...GLOW, look: Look.flame, speed: 6, pause: 1.5 }),
          ...spiral(4, 14, -13, { ...GLOW, speed: 4.5, pause: 0.32 }),
          fan(7, degrees(14), { ...GLOW, look: Look.flame, speed: 6, pause: 1.5 }),
        ],
      },
      {
        below: 0.33,
        central: true,
        stands: true,
        flood: { areas: ['edge', 'middle'], wet: 3.5, dry: 1.8 },
        summons: { kind: Kind['lost-soul'], count: 2 },
        pattern: [
          gapped(GLOW, 0),
          gapped(GLOW, 40),
          gapped(GLOW, 0, 1.5),
          ring(16, { ...GLOW, look: Look.flame, motion: Motion.cross, pause: 1.5 }),
          gapped(GLOW, 0),
          gapped(GLOW, -40),
          gapped(GLOW, 0, 1.5),
        ],
      },
    ],
  },
  /** The arena is her sundial: rays turn around her like the shadow around its hand. */
  [Kind['lady-midday']]: {
    ...BOSS,
    difficulty: 'hard',
    name: 'Lady Midday',
    radius: 1.3,
    hp: 1350,
    speed: 3.6,
    distance: 5,
    pattern: [
      fan(6, degrees(20), {
        ...NOON,
        ...SICKLE,
        motion: Motion.loop,
        speed: 6,
        range: 9,
        pause: 1.3,
      }),
      ...burst(fan(3, degrees(10), { ...NOON, speed: 8 }), 3, 0.9),
      fan(7, degrees(17), { ...NOON, pause: 1 }),
      ring(12, { ...NOON, ...SICKLE, motion: Motion.swirl, pause: 1.6 }),
    ],
    phases: [
      {
        below: 0.67,
        central: true,
        stands: true,
        pattern: [
          ...spiral(4, 24, 8, { ...NOON, speed: 5.5, pause: 0.2 }),
          ring(16, { ...NOON, ...SICKLE, motion: Motion.boomerang, range: 9, pause: 2 }),
          ...spiral(4, 24, -8, { ...NOON, speed: 5.5, pause: 0.2 }),
          ring(16, { ...NOON, ...SICKLE, motion: Motion.boomerang, range: 9, pause: 2 }),
        ],
      },
      {
        below: 0.33,
        summons: { kind: Kind['wheat-wraith'], count: 2 },
        pattern: [
          fan(10, degrees(14), { ...NOON, pause: 0.8 }),
          fan(9, degrees(14), { ...NOON, pause: 0.8 }),
          fan(10, degrees(14), { ...NOON, pause: 1.1 }),
          ring(18, { ...NOON, ...SICKLE, motion: Motion.swirl, pause: 1.2 }),
          ring(18, { ...NOON, motion: Motion.cross, pause: 1.6 }),
        ],
      },
    ],
  },
  /** Three heads that breathe one after another, and at last all at once. */
  [Kind['zmey-gorynych']]: {
    ...BOSS,
    difficulty: 'deadly',
    name: 'Zmey Gorynych',
    radius: 1.4,
    hp: 1450,
    speed: 3.4,
    distance: 5,
    pattern: [
      ...heads(5, 0.55, 1.3),
      ring(12, { ...BREATH, look: Look.spark, motion: Motion.swirl, speed: 5, pause: 1.4 }),
      ...heads(5, 0.45, 1.3),
      { ...ring(12, { ...BREATH, look: Look.claw, speed: 5, pause: 1.6 }), charge: 18 },
    ],
    phases: [
      {
        below: 0.67,
        central: true,
        stands: true,
        summons: { kind: Kind.whelp, count: 2 },
        pattern: [
          ...spiral(3, 18, 11, { ...BREATH, pause: 0.26 }),
          ...heads(5, 0.4, 1.4),
          ...spiral(3, 18, -11, { ...BREATH, pause: 0.26 }),
          { ...ring(18, { ...BREATH, look: Look.claw, speed: 5, pause: 2 }), charge: 18 },
        ],
      },
      {
        below: 0.33,
        pattern: [
          { ...ring(14, { ...BREATH, look: Look.claw, speed: 5, pause: 0.5 }), charge: 18 },
          { ...ring(16, { ...BREATH, look: Look.claw, speed: 5, pause: 1.2 }), charge: 18 },
          ...heads(5, 0.3, 1),
          ring(18, { ...BREATH, look: Look.spark, motion: Motion.cross, speed: 4.5, pause: 1.3 }),
          ...heads(5, 0.3, 1.4),
        ],
      },
    ],
  },
  /** Watches with every mask, comes out of the floor, and never lets the sleeper wake. */
  [Kind['dream-mother']]: {
    ...BOSS,
    difficulty: 'deadly',
    name: 'Mother of Nightmares',
    radius: 1.3,
    hp: 1500,
    speed: 3.6,
    distance: 5,
    pattern: [
      ...burst(fan(4, degrees(13), { ...DREAD, motion: Motion.dart, speed: 8.5 }), 3, 0.9),
      fan(7, degrees(19), { ...DREAD, ...EYE, speed: 5, pause: 1.2 }),
      ring(10, { ...DREAD, look: Look.skull, motion: Motion.boomerang, range: 9, pause: 1.6 }),
      ring(12, { ...DREAD, motion: Motion.cross, pause: 1.5 }),
    ],
    phases: [
      {
        below: 0.67,
        stands: true,
        wells: { count: 2, leaps: true, eruption: eruption(16, Look.needle, 4) },
        pattern: [
          ...spiral(5, 12, 11, {
            ...DREAD,
            ...EYE,
            motion: Motion.straight,
            speed: 4.5,
            pause: 0.3,
          }),
          fan(9, degrees(13), { ...DREAD, speed: 6, pause: 1 }),
          ring(16, { ...DREAD, look: Look.skull, motion: Motion.swirl, speed: 5, pause: 1.6 }),
        ],
      },
      {
        below: 0.33,
        central: true,
        stands: true,
        summons: { kind: Kind['night-hand'], count: 2 },
        wells: { count: 2, eruption: eruption(14, Look.needle, 2) },
        pattern: [
          ...spiral(6, 12, 9, { ...DREAD, speed: 4.5, pause: 0.32 }),
          gapped(DREAD, 0),
          gapped(DREAD, 40, 1.5),
          ...spiral(6, 12, -9, { ...DREAD, speed: 4.5, pause: 0.32 }),
          gapped(DREAD, 0),
          gapped(DREAD, -40, 1.5),
        ],
      },
    ],
  },
  /** Every layer that hides his death is a phase: the hare, the duck and at last the needle. */
  [Kind['deathless-king']]: {
    ...BOSS,
    difficulty: 'deadly',
    name: 'Koshchei the Undying',
    radius: 1.3,
    hp: 1600,
    speed: 3.2,
    distance: 5,
    pattern: [
      ring(12, { ...DEATH, motion: Motion.cross, pause: 1.1 }),
      ...burst(fan(3, degrees(12), { ...DEATH, look: Look.skull, speed: 8.5 }), 3, 0.9),
      fan(7, degrees(17), { ...DEATH, speed: 6, pause: 1.1 }),
      ring(12, { ...DEATH, look: Look.skull, motion: Motion.boomerang, range: 9, pause: 1.6 }),
    ],
    phases: [
      {
        below: 0.75,
        summons: { kind: Kind['grave-hare'], count: 2 },
        pattern: [
          { ...ring(16, { ...DEATH, pause: 1.2 }), charge: 18 },
          fan(8, degrees(14), { ...DEATH, look: Look.skull, speed: 6, pause: 0.9 }),
          { ...ring(16, { ...DEATH, pause: 1.6 }), charge: 18 },
          ring(18, { ...DEATH, motion: Motion.swirl, pause: 1.5 }),
        ],
      },
      {
        below: 0.5,
        stands: true,
        summons: { kind: Kind['iron-duck'], count: 2 },
        wells: { count: 2, leaps: true, eruption: eruption(16, Look.wisp, 4) },
        pattern: [
          ...spiral(5, 12, 11, { ...DEATH, look: Look.feather, speed: 4.5, pause: 0.3 }),
          fan(9, degrees(13), { ...DEATH, look: Look.feather, speed: 6, pause: 1.6 }),
        ],
      },
      {
        below: 0.25,
        central: true,
        stands: true,
        wells: { count: 2, eruption: eruption(14, Look.wisp, 2.5) },
        pattern: [
          ...spiral(2, 30, 13, { ...DEATH, look: Look.needle, speed: 6, pause: 0.14 }),
          gapped(DEATH, 0),
          gapped(DEATH, 40, 1.5),
          ...spiral(2, 30, -13, { ...DEATH, look: Look.needle, speed: 6, pause: 0.14 }),
          gapped(DEATH, 0),
          gapped(DEATH, -40, 1.5),
        ],
      },
    ],
  },

  // Secret bosses, see `Secret` in dungeon.ts. Harder than the boss of the same dungeon.
  /** Sweeps with its tail, dives through the arena, and at last burns in all directions. */
  [Kind.firebird]: {
    ...BOSS,
    name: 'Firebird',
    difficulty: 'deadly',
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
    name: 'Chernobog',
    difficulty: 'deadly',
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

/** Makes a monster, its projectiles and its attacks as fast as the rest of the game. */
function quicken(species: Species): Species {
  const pace = species.rank === 'boss' ? PACE.boss : PACE.others;
  const faster = <T extends Attack>(attack: T): T => ({
    ...attack,
    speed: attack.speed * pace.projectiles,
    pause: attack.pause / pace.attacks,
  });
  return {
    ...species,
    speed: Math.min(MAX_MONSTER_SPEED, species.speed * pace.walk),
    pattern: species.pattern.map(faster),
    ...(species.phases && {
      phases: species.phases.map((phase) => ({
        ...phase,
        pattern: phase.pattern.map(faster),
        // The rhythm of the wells stays, because the warning before them does.
        ...(phase.wells && {
          wells: {
            ...phase.wells,
            eruption: { ...faster(phase.wells.eruption), pause: phase.wells.eruption.pause },
          },
        }),
      })),
    }),
  };
}

export const MONSTERS = Object.fromEntries(
  Object.entries(DESIGNED).map(([kind, species]) => [kind, quicken(species)]),
) as Record<MonsterKind, Species>;

/** How close to the middle of this kind of character a projectile has to pass, in tiles. */
export const hitRadius = (kind: Kind) =>
  kind === Kind.player ? HIT_RADIUS : (MONSTERS[kind].radius ?? HIT_RADIUS);
/** Of the biggest monster. */
export const MAX_HIT_RADIUS = Math.max(
  ...Object.values(MONSTERS).map(({ radius = HIT_RADIUS }) => radius),
);
