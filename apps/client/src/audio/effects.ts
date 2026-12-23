import type { MonsterName, Rarity } from '@damn/shared';
import { VOICES } from './monsterVoices.js';
import { addNote, frequencyOf, normalise, pitchOf, SAMPLE_RATE, type Note } from './synth.js';

type Cry = 'hurt' | 'death';
type MonsterEffect = `${MonsterName}-${Cry}`;
type CommonEffect =
  | 'shoot'
  | 'bow'
  | 'loot'
  | `bag-${Rarity}`
  | 'levelUp'
  | 'death'
  | 'travel'
  | 'item'
  | 'explosion'
  | 'drink';
export type EffectName = CommonEffect | MonsterEffect;

interface Effect {
  notes: Note[];
  /** The loudest sample, 0 to 1. */
  peak: number;
  /** How many may sound at once. More would only add noise, so the rest are left out. */
  limit: number;
  /** Effects of the same crowd share their limit. */
  crowd?: Cry;
  /** Seconds before the same effect may start again. */
  gap?: number;
}

/** The same effect started twice within this time only sounds louder, not like two. */
const MIN_GAP = 0.03;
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
const ring = (names: string, step: number, seconds: number, volume: number) =>
  tune(names, step, seconds).map((note) => ({ ...note, at: note.at + 0.1, volume }));

/** Hisses at every frequency alike, for resonances to choose from. */
const AIR = { wave: 'noise', frequency: SAMPLE_RATE } as const;

/** The effects heard all the time are short and quiet, the rare ones may stand out. */
export const EFFECTS: Record<EffectName, Effect> = {
  ...MONSTER_EFFECTS,
  shoot: {
    notes: [
      // The air it cuts through.
      { ...AIR, resonances: [500, 1000], opening: 1.5, at: 0, seconds: 0.14, volume: 0.8 },
      { wave: 'triangle', frequency: 210, slideTo: 80, at: 0, seconds: 0.1, volume: 0.7 },
    ],
    peak: 0.22,
    limit: 4,
  },
  bow: {
    notes: [
      // The limbs snap back,
      {
        wave: 'triangle',
        frequency: 150,
        slideTo: 65,
        at: 0,
        seconds: 0.09,
        volume: 1,
        decay: 0.04,
      },
      { ...AIR, resonances: [1300, 600], at: 0, seconds: 0.03, volume: 0.9, decay: 0.01 },
      // the string hums,
      {
        wave: 'pulse',
        frequency: 118,
        slideTo: 104,
        resonances: [360, 720, 1400],
        opening: 0.6,
        at: 0.004,
        seconds: 0.26,
        volume: 0.9,
        decay: 0.06,
      },
      // and the arrow leaves.
      {
        ...AIR,
        resonances: [1500, 800],
        opening: 0.4,
        at: 0.02,
        seconds: 0.2,
        volume: 0.45,
        decay: 0.09,
      },
    ],
    peak: 0.3,
    limit: 4,
  },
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
  loot: { notes: tune('E5 B5 E6', 0.07, 0.35), peak: 0.35, limit: 2 },
  // The rarer, the longer and the brighter, so that nobody has to look.
  'bag-basic': { notes: THUD, peak: 0.3, limit: 3 },
  'bag-rare': { notes: [...THUD, ...ring('A4 E5 A5', 0.08, 0.5, 0.5)], peak: 0.4, limit: 2 },
  'bag-collector': {
    notes: [
      ...THUD,
      ...ring('D4 A4 D5 F#5 A5 D6', 0.09, 1.2, 0.5),
      { wave: 'triangle', frequency: 147, at: 0.1, seconds: 1.6, volume: 0.6, decay: 0.7 },
    ],
    peak: 0.5,
    limit: 1,
  },
  levelUp: { notes: tune('D5 F#5 A5 D6 A5 D6', 0.09, 0.9), peak: 0.45, limit: 1 },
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

export function renderEffect(name: EffectName): Float32Array<ArrayBuffer> {
  const { notes, peak } = EFFECTS[name];
  const seconds = Math.max(...notes.map((note) => note.at + note.seconds));
  // One sample more, so that rounding never moves the end of the sound to its start.
  const samples = new Float32Array(Math.ceil(seconds * SAMPLE_RATE) + 1);
  for (const note of notes) addNote(samples, note);
  normalise(samples, peak);
  return samples;
}

/** Decides which effects to leave out, so that a large fight neither overloads nor deafens. */
export function createLimiter() {
  const playing = new Map<string, { name: EffectName; start: number; end: number }[]>();
  /** Times in seconds. */
  return (name: EffectName, now: number, seconds: number) => {
    const { limit, crowd = name, gap = MIN_GAP } = EFFECTS[name];
    const active = (playing.get(crowd) ?? []).filter(({ end }) => end > now);
    playing.set(crowd, active);
    if (active.length >= limit) return false;
    if (active.some((other) => other.name === name && now - other.start < gap)) return false;
    active.push({ name, start: now, end: now + seconds });
    return true;
  };
}
