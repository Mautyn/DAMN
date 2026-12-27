import type { ClassId, SpecialEffect } from '@damn/shared';
import type { Effect } from './effects.js';
import type { Note } from './synth.js';

/** The sounds of a fight, apart from the voices of monsters in `monsterVoices.ts`. */

type Blow = 'hurt-light' | 'hurt' | 'hurt-heavy';
type Warning = `warn-${'lane' | 'well' | 'water' | 'fire' | 'sprouts'}`;
type CombatEffect =
  | Blow
  | Warning
  | `shoot-${ClassId}`
  | `power-${ClassId}`
  | `special-${SpecialEffect['kind']}`
  | 'enemy-shot'
  | 'enemy-volley'
  | 'heartbeat'
  | 'stun'
  | 'thorns'
  | 'wave';

/** Shots are heard all the time, so none of them may sound the same twice in a row. */
const SHOT = { limit: 4, variants: 3 };
/** Everything else gives way for this long, in seconds, when the player is really hurt. */
const FLINCH = { seconds: 0.2, effects: true };
/** What the player must not miss. Nothing makes it quieter. */
const PAIN = { crowd: 'pain', limit: 4, isUrgent: true };
const WARNING = { limit: 1, gap: 0.4, isUrgent: true };

/** The body of a blow is low, and its edge is high enough for the speakers of a laptop. */
const blow = (seconds: number, edge: number): Note[] => [
  { wave: 'pulse', frequency: 233, slideTo: 82, at: 0, seconds, volume: 0.7 },
  { wave: 'triangle', frequency: 117, slideTo: 41, at: 0, seconds: seconds * 1.25, volume: 0.9 },
  { wave: 'pulse', frequency: 932, slideTo: 466, at: 0, seconds: seconds * 0.7, volume: edge },
  { wave: 'noise', frequency: 4200, slideTo: 900, at: 0, seconds: seconds * 0.6, volume: 0.9 },
];

/** A few short notes at these frequencies, one after another. */
const steps = (frequencies: number[], step: number, note: Omit<Note, 'at' | 'frequency'>) =>
  frequencies.map((frequency, i): Note => ({ ...note, frequency, at: i * step }));

export const COMBAT_EFFECTS: Record<CombatEffect, Effect> = {
  // The player is hit. Harsh, unlike any cry of a monster, and the worse the longer.
  'hurt-light': {
    notes: [
      { wave: 'pulse', frequency: 700, slideTo: 350, at: 0, seconds: 0.07, volume: 0.6 },
      { wave: 'triangle', frequency: 180, slideTo: 90, at: 0, seconds: 0.09, volume: 0.8 },
      { wave: 'noise', frequency: 3000, slideTo: 900, at: 0, seconds: 0.06, volume: 0.6 },
    ],
    peak: 0.2,
    weight: 1,
    // Fire and poison take a little health all the time.
    gap: 0.5,
    ...PAIN,
  },
  hurt: { notes: blow(0.16, 0.6), peak: 0.48, weight: 2, gap: 0.12, duck: FLINCH, ...PAIN },
  'hurt-heavy': {
    notes: [
      ...blow(0.3, 0.7),
      { wave: 'noise', frequency: 1600, slideTo: 250, at: 0.05, seconds: 0.4, volume: 0.8 },
      { wave: 'triangle', frequency: 90, slideTo: 32, at: 0.04, seconds: 0.45, volume: 1.2 },
    ],
    peak: 0.65,
    weight: 3,
    gap: 0.12,
    duck: FLINCH,
    ...PAIN,
  },
  /** Two soft thumps, each with a knock that small speakers can play. */
  heartbeat: {
    notes: [0, 0.16].flatMap((at, i): Note[] => [
      { wave: 'triangle', frequency: 95, slideTo: 48, at, seconds: 0.13, volume: 1.2 - i * 0.3 },
      { wave: 'triangle', frequency: 520, slideTo: 210, at, seconds: 0.06, volume: 0.6 - i * 0.15 },
    ]),
    peak: 0.34,
    limit: 1,
    isUrgent: true,
  },

  // What is about to happen to the floor. Each of them rises, because the worst is yet to come.
  /** Something big is about to run. */
  'warn-lane': {
    notes: [
      { wave: 'pulse', frequency: 210, slideTo: 640, at: 0, seconds: 0.85, volume: 1, tremble: 22 },
      { wave: 'noise', frequency: 900, slideTo: 4200, at: 0, seconds: 0.85, volume: 0.6 },
    ],
    peak: 0.4,
    ...WARNING,
  },
  /** Something is coming out of the ground or out of a wall. */
  'warn-well': {
    notes: [
      {
        wave: 'pulse',
        frequency: 150,
        slideTo: 330,
        at: 0,
        seconds: 0.8,
        volume: 0.8,
        tremble: 11,
      },
      {
        wave: 'triangle',
        frequency: 420,
        slideTo: 880,
        at: 0,
        seconds: 0.8,
        volume: 0.7,
        tremble: 11,
      },
      {
        wave: 'noise',
        frequency: 700,
        slideTo: 1900,
        at: 0,
        seconds: 0.8,
        volume: 0.7,
        tremble: 9,
      },
    ],
    peak: 0.5,
    ...WARNING,
  },
  /** Bubbles, each higher than the one before. */
  'warn-water': {
    notes: [
      ...steps([330, 420, 380, 520, 470, 660], 0.13, {
        wave: 'triangle',
        seconds: 0.12,
        volume: 1,
      }).map((note) => ({ ...note, slideTo: note.frequency * 1.8 })),
      { wave: 'noise', frequency: 600, slideTo: 2600, at: 0, seconds: 0.9, volume: 0.35 },
    ],
    peak: 0.38,
    ...WARNING,
  },
  /** It crackles and hisses. */
  'warn-fire': {
    notes: [
      { wave: 'noise', frequency: 1500, slideTo: 8000, at: 0, seconds: 0.8, volume: 0.6 },
      {
        wave: 'noise',
        frequency: 1800,
        slideTo: 3200,
        at: 0,
        seconds: 0.8,
        volume: 0.8,
        tremble: 26,
      },
      { wave: 'pulse', frequency: 440, slideTo: 880, at: 0, seconds: 0.8, volume: 0.35 },
    ],
    peak: 0.34,
    ...WARNING,
  },
  /** Wood that creaks while it grows. */
  'warn-sprouts': {
    notes: [
      ...steps([360, 430, 520, 640], 0.16, {
        wave: 'pulse',
        seconds: 0.14,
        volume: 0.7,
        tremble: 34,
      }).map((note) => ({ ...note, slideTo: note.frequency * 1.25 })),
      { wave: 'noise', frequency: 2400, slideTo: 3600, at: 0, seconds: 0.7, volume: 0.3 },
    ],
    peak: 0.36,
    ...WARNING,
  },

  // Shots of players, one for each class.
  /** A blade is broad and low. */
  'shoot-warrior': {
    notes: [
      { wave: 'noise', frequency: 1300, slideTo: 5200, at: 0, seconds: 0.15, volume: 0.9 },
      { wave: 'triangle', frequency: 300, slideTo: 95, at: 0, seconds: 0.13, volume: 0.9 },
    ],
    peak: 0.24,
    ...SHOT,
  },
  /** A pickaxe turns over in the air. */
  'shoot-welldigger': {
    notes: [
      ...[0, 0.07].map((at): Note => ({
        wave: 'noise',
        frequency: 1000,
        slideTo: 2600,
        at,
        seconds: 0.07,
        volume: 0.8,
      })),
      { wave: 'triangle', frequency: 230, slideTo: 80, at: 0, seconds: 0.15, volume: 1.1 },
      { wave: 'pulse', frequency: 740, at: 0, seconds: 0.05, volume: 0.2, decay: 0.02 },
    ],
    peak: 0.24,
    ...SHOT,
  },
  'shoot-archer': {
    notes: [
      { wave: 'noise', frequency: 3000, slideTo: 9000, at: 0, seconds: 0.12, volume: 0.6 },
      { wave: 'triangle', frequency: 420, slideTo: 150, at: 0, seconds: 0.1, volume: 0.8 },
    ],
    peak: 0.22,
    ...SHOT,
  },
  /** A dagger is thin and quick. */
  'shoot-shade': {
    notes: [
      { wave: 'noise', frequency: 6000, slideTo: 12000, at: 0, seconds: 0.07, volume: 0.6 },
      { wave: 'triangle', frequency: 1150, slideTo: 520, at: 0, seconds: 0.06, volume: 0.7 },
    ],
    peak: 0.18,
    ...SHOT,
  },
  /** A bolt crackles away from the staff. */
  'shoot-mage': {
    notes: [
      { wave: 'pulse', frequency: 330, slideTo: 720, at: 0, seconds: 0.11, volume: 0.5 },
      { wave: 'triangle', frequency: 560, slideTo: 230, at: 0, seconds: 0.13, volume: 0.8 },
      { wave: 'noise', frequency: 5000, slideTo: 1500, at: 0, seconds: 0.1, volume: 0.3 },
    ],
    peak: 0.2,
    ...SHOT,
  },
  /** Leaves rustle around a soft note. */
  'shoot-herbalist': {
    notes: [
      { wave: 'triangle', frequency: 520, slideTo: 780, at: 0, seconds: 0.12, volume: 0.8 },
      { wave: 'noise', frequency: 4500, slideTo: 2600, at: 0, seconds: 0.05, volume: 0.4 },
      { wave: 'noise', frequency: 3600, slideTo: 2200, at: 0.05, seconds: 0.07, volume: 0.3 },
    ],
    peak: 0.2,
    ...SHOT,
  },

  /** Duller than anything a player shoots. */
  'enemy-shot': {
    notes: [
      { wave: 'noise', frequency: 1500, slideTo: 500, at: 0, seconds: 0.12, volume: 0.6 },
      { wave: 'triangle', frequency: 260, slideTo: 110, at: 0, seconds: 0.12, volume: 1 },
    ],
    peak: 0.14,
    limit: 3,
    variants: 3,
  },
  /** So many at once that there is nowhere to stand. */
  'enemy-volley': {
    notes: [
      {
        wave: 'noise',
        frequency: 2600,
        slideTo: 500,
        at: 0,
        seconds: 0.3,
        volume: 0.8,
        decay: 0.12,
      },
      { wave: 'pulse', frequency: 290, slideTo: 120, at: 0, seconds: 0.22, volume: 0.5 },
      { wave: 'triangle', frequency: 150, slideTo: 55, at: 0, seconds: 0.28, volume: 1.1 },
    ],
    peak: 0.3,
    limit: 2,
    variants: 3,
    gap: 0.15,
  },

  // Somebody uses a class item.
  /** A war horn, a fifth up. */
  'power-warrior': {
    notes: [
      { wave: 'pulse', frequency: 196, at: 0, seconds: 0.14, volume: 0.8 },
      { wave: 'triangle', frequency: 392, at: 0, seconds: 0.14, volume: 0.5 },
      { wave: 'pulse', frequency: 294, at: 0.13, seconds: 0.45, volume: 0.9, decay: 0.3 },
      { wave: 'triangle', frequency: 587, at: 0.13, seconds: 0.45, volume: 0.5, decay: 0.3 },
    ],
    peak: 0.36,
    limit: 2,
  },
  /** The flame of a lantern catches. */
  'power-welldigger': {
    notes: [
      { wave: 'noise', frequency: 700, slideTo: 3600, at: 0, seconds: 0.22, volume: 0.6 },
      { wave: 'triangle', frequency: 988, at: 0.08, seconds: 0.4, volume: 0.6, decay: 0.12 },
      { wave: 'triangle', frequency: 1480, at: 0.08, seconds: 0.3, volume: 0.3, decay: 0.08 },
    ],
    peak: 0.32,
    limit: 2,
  },
  /** Many bows, and arrows that whistle down. */
  'power-archer': {
    notes: [
      ...[0, 0.04, 0.08].flatMap((at, i): Note[] => [
        { wave: 'noise', frequency: 3000, slideTo: 9000, at, seconds: 0.12, volume: 0.5 },
        { wave: 'triangle', frequency: 420 + i * 50, slideTo: 150, at, seconds: 0.1, volume: 0.7 },
      ]),
      { wave: 'triangle', frequency: 1900, slideTo: 620, at: 0.16, seconds: 0.36, volume: 0.35 },
      { wave: 'noise', frequency: 9000, slideTo: 2600, at: 0.16, seconds: 0.38, volume: 0.35 },
    ],
    peak: 0.34,
    limit: 2,
  },
  /** Cloth is thrown over someone, and the world goes quiet. */
  'power-shade': {
    notes: [
      { wave: 'noise', frequency: 3200, slideTo: 500, at: 0, seconds: 0.3, volume: 0.7 },
      { wave: 'pulse', frequency: 622, slideTo: 208, at: 0.03, seconds: 0.35, volume: 0.3 },
      { wave: 'triangle', frequency: 740, slideTo: 247, at: 0.03, seconds: 0.35, volume: 0.6 },
    ],
    peak: 0.32,
    limit: 2,
  },
  /** A word is spoken, and the ground explodes. */
  'power-mage': {
    notes: [
      { wave: 'pulse', frequency: 523, slideTo: 1568, at: 0, seconds: 0.1, volume: 0.6 },
      { wave: 'triangle', frequency: 160, slideTo: 30, at: 0.06, seconds: 0.5, volume: 1.2 },
      {
        wave: 'noise',
        frequency: 6000,
        slideTo: 300,
        at: 0.06,
        seconds: 0.6,
        volume: 1,
        decay: 0.2,
      },
    ],
    peak: 0.45,
    limit: 2,
  },
  /** A censer swings on its chain. */
  'power-herbalist': {
    notes: [
      { wave: 'triangle', frequency: 659, at: 0, seconds: 0.5, volume: 0.8, decay: 0.2 },
      { wave: 'triangle', frequency: 988, at: 0.1, seconds: 0.5, volume: 0.6, decay: 0.2 },
      { wave: 'noise', frequency: 1200, slideTo: 3800, at: 0, seconds: 0.45, volume: 0.25 },
    ],
    peak: 0.32,
    limit: 2,
  },
  /** Stars around a head. */
  stun: {
    notes: steps([1175, 1397, 1175, 1397], 0.06, { wave: 'triangle', seconds: 0.07, volume: 1 }),
    peak: 0.2,
    limit: 1,
  },
  /** Quiet, because they grow every second. */
  thorns: {
    notes: [
      { wave: 'noise', frequency: 2000, slideTo: 5500, at: 0, seconds: 0.1, volume: 0.6 },
      { wave: 'triangle', frequency: 390, slideTo: 620, at: 0, seconds: 0.12, volume: 0.8 },
    ],
    peak: 0.13,
    limit: 2,
    variants: 3,
  },
  wave: {
    notes: [
      { wave: 'noise', frequency: 500, slideTo: 4200, at: 0, seconds: 0.25, volume: 0.8 },
      { wave: 'noise', frequency: 4200, slideTo: 600, at: 0.22, seconds: 0.35, volume: 0.6 },
      { wave: 'triangle', frequency: 110, slideTo: 260, at: 0, seconds: 0.35, volume: 0.9 },
    ],
    peak: 0.34,
    limit: 1,
  },

  // What rare and collector class items add, by what it does.
  'special-bolts': {
    notes: [
      { wave: 'pulse', frequency: 1050, slideTo: 260, at: 0, seconds: 0.12, volume: 0.5 },
      { wave: 'noise', frequency: 7000, slideTo: 1800, at: 0, seconds: 0.14, volume: 0.7 },
    ],
    peak: 0.2,
    limit: 2,
    variants: 3,
  },
  'special-burst': {
    notes: [
      { wave: 'triangle', frequency: 210, slideTo: 60, at: 0, seconds: 0.3, volume: 1.1 },
      { wave: 'noise', frequency: 900, slideTo: 4800, at: 0, seconds: 0.28, volume: 0.8 },
    ],
    peak: 0.34,
    limit: 2,
  },
  'special-finale': {
    notes: [
      { wave: 'triangle', frequency: 2100, slideTo: 420, at: 0, seconds: 0.16, volume: 0.6 },
      { wave: 'triangle', frequency: 200, slideTo: 45, at: 0.14, seconds: 0.35, volume: 1.2 },
      { wave: 'noise', frequency: 6000, slideTo: 700, at: 0.14, seconds: 0.35, volume: 0.8 },
    ],
    peak: 0.4,
    limit: 1,
  },
  /** Iron snaps shut. */
  'special-freeze': {
    notes: [
      { wave: 'noise', frequency: 8000, slideTo: 3000, at: 0, seconds: 0.05, volume: 0.8 },
      { wave: 'pulse', frequency: 1245, at: 0.02, seconds: 0.3, volume: 0.4, decay: 0.08 },
      { wave: 'triangle', frequency: 1865, at: 0.02, seconds: 0.35, volume: 0.6, decay: 0.12 },
    ],
    peak: 0.28,
    limit: 1,
  },
  /** An evil eye opens. */
  'special-expose': {
    notes: [
      { wave: 'pulse', frequency: 466, slideTo: 440, at: 0, seconds: 0.4, volume: 0.5, tremble: 8 },
      {
        wave: 'triangle',
        frequency: 659,
        slideTo: 622,
        at: 0,
        seconds: 0.4,
        volume: 0.8,
        tremble: 8,
      },
    ],
    peak: 0.26,
    limit: 1,
  },
  'special-slow': {
    notes: [
      {
        wave: 'triangle',
        frequency: 520,
        slideTo: 190,
        at: 0,
        seconds: 0.5,
        volume: 0.9,
        tremble: 6,
      },
      { wave: 'noise', frequency: 1800, slideTo: 500, at: 0, seconds: 0.5, volume: 0.4 },
    ],
    peak: 0.26,
    limit: 1,
  },
  'special-haste': {
    notes: steps([587, 740, 880, 1175], 0.05, { wave: 'triangle', seconds: 0.08, volume: 1 }),
    peak: 0.24,
    limit: 1,
  },
  'special-heal': {
    notes: steps([523, 659, 784], 0.09, { wave: 'triangle', seconds: 0.3, volume: 1, decay: 0.12 }),
    peak: 0.26,
    limit: 1,
  },
  /** Life leaves someone and comes to someone else. */
  'special-leech': {
    notes: [
      { wave: 'triangle', frequency: 740, slideTo: 370, at: 0, seconds: 0.16, volume: 0.8 },
      { wave: 'triangle', frequency: 440, slideTo: 880, at: 0.15, seconds: 0.25, volume: 1 },
    ],
    peak: 0.26,
    limit: 1,
  },
  'special-mana': {
    notes: steps([880, 1109, 1319], 0.06, { wave: 'pulse', seconds: 0.1, volume: 1, decay: 0.05 }),
    peak: 0.2,
    limit: 1,
  },
};
