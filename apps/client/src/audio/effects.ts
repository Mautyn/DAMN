import type { MonsterName, Rarity } from '@damn/shared';
import { COMBAT_EFFECTS } from './combatSounds.js';
import { VOICES } from './monsterVoices.js';
import { addNote, frequencyOf, normalise, pitchOf, SAMPLE_RATE, type Note } from './synth.js';

type Cry = 'hurt' | 'death';
type MonsterEffect = `${MonsterName}-${Cry}`;
type CommonEffect =
  | keyof typeof COMBAT_EFFECTS
  | 'loot'
  | 'coins'
  | `bag-${Rarity}`
  | 'levelUp'
  | 'mission'
  | 'portal'
  | 'death'
  | 'travel'
  | 'item'
  | 'explosion'
  | 'triple'
  | 'slam'
  | 'cleave'
  | 'hurl'
  | 'blink'
  | 'jingle'
  | 'escape'
  | 'rumble'
  | 'gush'
  | 'drink'
  | 'ward'
  | 'spent';
export type EffectName = CommonEffect | MonsterEffect;

/** How everything else gives way to an effect. */
export interface Duck {
  seconds: number;
  /** Whether other effects do it too, and not only the music. */
  effects: boolean;
}

export interface Effect {
  notes: Note[];
  /** The loudest sample, 0 to 1. */
  peak: number;
  /** How many may sound at once. More would only add noise, so the rest are left out. */
  limit: number;
  /** Effects of the same crowd share their limit. */
  crowd?: string;
  /** Seconds before the same effect may start again. */
  gap?: number;
  /** The gap counts from everything in the crowd that weighs as much or more, but not from less. */
  weight?: number;
  /** How many versions there are, which never repeat twice in a row. One when left out. */
  variants?: number;
  /** Never made quieter by other effects. */
  isUrgent?: boolean;
  duck?: Duck;
}

/** The same effect started twice within this time only sounds louder, not like two. */
const MIN_GAP = 0.03;
/** No gap is longer. */
const LONGEST_GAP = 0.5;
/** A cry with every hit of a fast weapon would be a stutter. */
const HURT_GAP = 0.12;

/** Notes one after another. The last one rings. */
const tune = (names: string, step: number, ring: number): Note[] =>
  names.split(' ').map((name, i, all) => ({
    wave: 'pulse',
    frequency: frequencyOf(pitchOf(name)),
    at: i * step,
    seconds: i === all.length - 1 ? ring : step,
    volume: 1,
    decay: i === all.length - 1 ? ring / 3 : step * 2,
  }));

const MONSTER_EFFECTS = Object.fromEntries(
  Object.entries(VOICES).flatMap(([name, { hurt, death, volume = 1 }]): [string, Effect][] => [
    [`${name}-hurt`, { notes: hurt, peak: 0.3 * volume, limit: 4, crowd: 'hurt', gap: HURT_GAP }],
    [`${name}-death`, { notes: death, peak: 0.42 * volume, limit: 4, crowd: 'death' }],
  ]),
) as Record<MonsterEffect, Effect>;

/** A full sack hits the ground. */
const THUD: Note[] = [
  { wave: 'triangle', frequency: 150, slideTo: 55, at: 0, seconds: 0.14, volume: 1.2 },
  { wave: 'noise', frequency: 2200, slideTo: 500, at: 0, seconds: 0.16, volume: 0.5, decay: 0.05 },
];
/** What rings inside it, just after the thud. */
const ring = (names: string, step: number, seconds: number, volume: number, at = 0.1) =>
  tune(names, step, seconds).map((note) => ({ ...note, at: note.at + at, volume }));

/** The effects heard all the time are short and quiet, the rare ones may stand out. */
export const EFFECTS: Record<EffectName, Effect> = {
  ...MONSTER_EFFECTS,
  ...COMBAT_EFFECTS,
  item: {
    notes: [
      { wave: 'triangle', frequency: 262, slideTo: 523, at: 0, seconds: 0.25, volume: 1 },
      { wave: 'pulse', frequency: 392, slideTo: 784, at: 0.08, seconds: 0.35, volume: 0.4 },
    ],
    peak: 0.35,
    limit: 3,
  },
  explosion: {
    notes: [
      { wave: 'triangle', frequency: 160, slideTo: 30, at: 0, seconds: 0.5, volume: 1.2 },
      { wave: 'noise', frequency: 6000, slideTo: 300, at: 0, seconds: 0.6, volume: 1, decay: 0.2 },
    ],
    peak: 0.45,
    limit: 2,
  },
  /** One blow kills three monsters. Deeper than any of their cries, so that it is heard under them. */
  triple: {
    notes: [
      { wave: 'triangle', frequency: 98, slideTo: 33, at: 0, seconds: 0.6, volume: 1.4 },
      { wave: 'pulse', frequency: 73, slideTo: 49, at: 0, seconds: 0.4, volume: 0.4, decay: 0.15 },
      {
        wave: 'noise',
        frequency: 1200,
        slideTo: 150,
        at: 0,
        seconds: 0.4,
        volume: 0.6,
        decay: 0.1,
      },
    ],
    peak: 0.48,
    limit: 1,
  },
  /** Someone lands hard, or the ground shakes. */
  slam: {
    notes: [
      { wave: 'triangle', frequency: 110, slideTo: 28, at: 0, seconds: 0.4, volume: 1.4 },
      {
        wave: 'noise',
        frequency: 1800,
        slideTo: 200,
        at: 0,
        seconds: 0.45,
        volume: 0.8,
        decay: 0.12,
      },
    ],
    peak: 0.45,
    limit: 2,
  },
  /** A great blade cuts through the air. */
  cleave: {
    notes: [
      { wave: 'noise', frequency: 700, slideTo: 7000, at: 0, seconds: 0.35, volume: 1 },
      { wave: 'pulse', frequency: 196, slideTo: 98, at: 0, seconds: 0.4, volume: 0.5 },
      { wave: 'triangle', frequency: 180, slideTo: 60, at: 0.05, seconds: 0.35, volume: 1 },
    ],
    peak: 0.4,
    limit: 2,
  },
  /** A stone stops a projectile and flies off. */
  hurl: {
    notes: [
      { wave: 'triangle', frequency: 240, slideTo: 70, at: 0, seconds: 0.12, volume: 1.2 },
      { wave: 'noise', frequency: 2600, slideTo: 500, at: 0, seconds: 0.14, volume: 0.7 },
    ],
    peak: 0.3,
    limit: 3,
  },
  /** Air closes where the Shade was. */
  blink: {
    notes: [
      { wave: 'noise', frequency: 1200, slideTo: 9000, at: 0, seconds: 0.14, volume: 0.7 },
      { wave: 'triangle', frequency: 880, slideTo: 220, at: 0.05, seconds: 0.18, volume: 0.6 },
    ],
    peak: 0.3,
    limit: 2,
  },
  // The earth before a well overflows, and the water that brings somebody out of it.
  rumble: {
    notes: [
      {
        wave: 'triangle',
        frequency: 48,
        slideTo: 70,
        at: 0,
        seconds: 2.4,
        volume: 1.2,
        tremble: 9,
      },
      { wave: 'noise', frequency: 260, slideTo: 700, at: 0, seconds: 2.4, volume: 0.8, tremble: 7 },
    ],
    peak: 0.45,
    limit: 1,
  },
  gush: {
    notes: [
      { wave: 'triangle', frequency: 70, slideTo: 210, at: 0, seconds: 0.5, volume: 1.1 },
      { wave: 'noise', frequency: 900, slideTo: 6500, at: 0, seconds: 0.5, volume: 0.9 },
      { wave: 'noise', frequency: 5000, slideTo: 700, at: 0.45, seconds: 0.7, volume: 0.6 },
    ],
    peak: 0.42,
    limit: 1,
  },
  /** A low bell, when nobody can hurt a boss any more. */
  ward: {
    notes: [
      { wave: 'triangle', frequency: 98, at: 0, seconds: 1.4, volume: 1.2, decay: 0.6 },
      { wave: 'pulse', frequency: 147, slideTo: 139, at: 0, seconds: 1, volume: 0.3, decay: 0.4 },
      { wave: 'triangle', frequency: 233, at: 0.05, seconds: 0.8, volume: 0.5, decay: 0.3 },
    ],
    peak: 0.45,
    limit: 1,
  },
  /** Something breaks, and it is the turn of the players. */
  spent: {
    notes: [
      {
        wave: 'noise',
        frequency: 5000,
        slideTo: 800,
        at: 0,
        seconds: 0.3,
        volume: 0.8,
        decay: 0.1,
      },
      ...tune('C5 E5 G5', 0.08, 0.4).map((note) => ({ ...note, at: note.at + 0.05, volume: 0.6 })),
    ],
    peak: 0.4,
    limit: 1,
  },
  drink: {
    notes: [330, 415, 554].map((frequency, i) => ({
      wave: 'triangle',
      frequency,
      slideTo: frequency * 1.5,
      at: i * 0.09,
      seconds: 0.09,
      volume: 1,
    })),
    peak: 0.3,
    limit: 1,
  },
  // The sack of a treasurer, with every few steps he takes.
  jingle: {
    notes: [3100, 3900, 3500, 4400].map((frequency, i) => ({
      wave: 'triangle',
      frequency,
      at: i * 0.045,
      seconds: 0.12,
      volume: 1 - i * 0.15,
      decay: 0.03,
    })),
    peak: 0.2,
    limit: 2,
  },
  // He giggles and drops into his hole.
  escape: {
    notes: [
      ...[620, 740, 660, 780].map((frequency, i): Note => ({
        wave: 'pulse',
        frequency,
        slideTo: frequency * 0.8,
        at: i * 0.09,
        seconds: 0.08,
        volume: 0.7,
      })),
      { wave: 'triangle', frequency: 500, slideTo: 60, at: 0.36, seconds: 0.35, volume: 1.2 },
    ],
    peak: 0.4,
    limit: 1,
  },
  loot: { notes: tune('E5 B5 E6', 0.07, 0.35), peak: 0.18, limit: 2 },
  /** Two coins in a palm. Quiet, because it follows many kills. */
  coins: { notes: tune('B6 E7', 0.05, 0.18), peak: 0.16, limit: 1 },
  // The rarer, the longer and the brighter, so that nobody has to look.
  'bag-basic': { notes: THUD, peak: 0.3, limit: 3 },
  'bag-rare': { notes: [...THUD, ...ring('A4 E5 A5', 0.08, 0.5, 1)], peak: 0.55, limit: 2 },
  'bag-collector': {
    notes: [
      ...THUD,
      // Later than in a rare bag, so that the music is out of the way by then.
      ...ring('D4 A4 D5 F#5 A5 D6', 0.09, 1.2, 1, 0.25),
      { wave: 'triangle', frequency: 147, at: 0.25, seconds: 1.6, volume: 0.6, decay: 0.7 },
    ],
    peak: 0.6,
    limit: 1,
    duck: { seconds: 0.9, effects: false },
  },
  /** The reeve owes the player something. */
  mission: { notes: tune('G5 B5 D6 G6', 0.1, 0.6), peak: 0.27, limit: 1 },
  /** The air tears open. */
  portal: {
    notes: [
      {
        wave: 'triangle',
        frequency: 131,
        slideTo: 392,
        at: 0,
        seconds: 0.8,
        volume: 1,
        tremble: 7,
      },
      {
        wave: 'pulse',
        frequency: 392,
        slideTo: 784,
        at: 0.1,
        seconds: 0.8,
        volume: 0.4,
        tremble: 7,
      },
      { wave: 'noise', frequency: 600, slideTo: 3800, at: 0, seconds: 0.9, volume: 0.4 },
    ],
    peak: 0.4,
    limit: 1,
  },
  levelUp: { notes: tune('D5 F#5 A5 D6 A5 D6', 0.09, 0.9), peak: 0.37, limit: 1 },
  travel: {
    notes: [
      { wave: 'triangle', frequency: 90, slideTo: 520, at: 0, seconds: 0.7, volume: 1 },
      { wave: 'noise', frequency: 700, slideTo: 5000, at: 0, seconds: 0.6, volume: 0.4 },
    ],
    peak: 0.35,
    limit: 1,
  },
  death: {
    notes: [
      ...tune('D5 C#5 C5 B4 Bb4 A4 D4', 0.16, 1.1),
      { wave: 'triangle', frequency: 147, slideTo: 37, at: 0.96, seconds: 1.2, volume: 1.2 },
    ],
    peak: 0.5,
    limit: 1,
  },
};

/** Versions of an effect have other noise and slide a little further or less far. */
const VARIANTS = [
  { frequency: 1, slide: 1 },
  { frequency: 1.04, slide: 1.18 },
  { frequency: 0.96, slide: 0.85 },
];

export function renderEffect(name: EffectName, variant = 0): Float32Array<ArrayBuffer> {
  const { notes, peak } = EFFECTS[name];
  const seconds = Math.max(...notes.map((note) => note.at + note.seconds));
  // One sample more, so that rounding never moves the end of the sound to its start.
  const samples = new Float32Array(Math.ceil(seconds * SAMPLE_RATE) + 1);
  const { frequency, slide } = VARIANTS[variant % VARIANTS.length] ?? { frequency: 1, slide: 1 };
  for (const note of notes)
    addNote(samples, {
      ...note,
      frequency: note.frequency * frequency,
      ...(note.slideTo && { slideTo: note.slideTo * frequency * slide }),
      seed: variant,
    });
  normalise(samples, peak);
  return samples;
}

/** Decides which effects to leave out, so that a large fight neither overloads nor deafens. */
export function createLimiter() {
  const started = new Map<string, { name: EffectName; start: number; end: number }[]>();
  /** Times in seconds. */
  return (name: EffectName, now: number, seconds: number) => {
    const { limit, crowd = name, gap = MIN_GAP, weight } = EFFECTS[name];
    // Longer than they sound, because the gap after a short one may be longer.
    const recent = (started.get(crowd) ?? []).filter(
      ({ start, end }) => end > now || now - start < LONGEST_GAP,
    );
    started.set(crowd, recent);
    if (recent.filter(({ end }) => end > now).length >= limit) return false;
    const isInTheWay = (other: EffectName) =>
      other === name || (weight !== undefined && (EFFECTS[other].weight ?? 0) >= weight);
    if (recent.some((other) => now - other.start < gap && isInTheWay(other.name))) return false;
    recent.push({ name, start: now, end: now + seconds });
    return true;
  };
}
