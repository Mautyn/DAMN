/** Chiptune sound as plain numbers, so it can be computed in a worker and tested without a browser. */

/** Samples per second. Low enough to be quick to compute, and the dull top suits the night. */
export const SAMPLE_RATE = 24_000;

export type Wave = 'square' | 'pulse' | 'triangle' | 'noise';

export interface Note {
  wave: Wave;
  /** In Hz. For noise, how often its value changes: the lower, the darker. */
  frequency: number;
  /** Where the frequency slides to by the end of the note. */
  slideTo?: number;
  /** When it starts, in seconds. */
  at: number;
  seconds: number;
  volume: number;
  /** After how many seconds the volume falls to about a third. Constant when left out. */
  decay?: number;
  vibrato?: boolean;
  /** How many times a second it nearly fades out: slow is a wail, fast a growl or a croak. */
  tremble?: number;
  /** Another whole number makes other noise. */
  seed?: number;
}

/** Fades at both ends of a note. Without them every note would click. */
const ATTACK = 0.004;
const RELEASE = 0.02;
const VIBRATO = { after: 0.25, rate: 5.5, depth: 0.006 };

/** Adds a note to the samples. What does not fit continues at the start, so that music can loop. */
export function addNote(samples: Float32Array, note: Note) {
  const {
    wave,
    frequency,
    slideTo = frequency,
    seconds,
    volume,
    decay = Infinity,
    tremble = 0,
  } = note;
  const start = Math.round(note.at * SAMPLE_RATE);
  const length = Math.round(seconds * SAMPLE_RATE);
  const random = createRandom(note.seed);
  let phase = 0;
  let noise = random();
  for (let i = 0; i < length; i++) {
    const time = i / SAMPLE_RATE;
    let step = (frequency * (slideTo / frequency) ** (i / length)) / SAMPLE_RATE;
    if (note.vibrato && time > VIBRATO.after)
      step *= 1 + VIBRATO.depth * Math.sin(2 * Math.PI * VIBRATO.rate * (time - VIBRATO.after));

    const value = wave === 'noise' ? noise : oscillate(wave, phase, step);
    const fade = Math.min(1, time / ATTACK, (seconds - time) / RELEASE);
    const strength = 1 - 0.45 * (1 - Math.cos(2 * Math.PI * tremble * time));
    const at = (start + i) % samples.length;
    samples[at] = (samples[at] ?? 0) + value * volume * strength * fade * Math.exp(-time / decay);

    phase += step;
    if (phase >= 1) {
      phase %= 1;
      noise = random();
    }
  }
}

function oscillate(wave: Exclude<Wave, 'noise'>, phase: number, step: number) {
  if (wave === 'triangle') return 1 - 4 * Math.abs(phase - 0.5);
  const width = wave === 'square' ? 0.5 : 0.25;
  const value = phase < width ? 1 : -1;
  // Centred on zero, because a narrow pulse is low most of the time.
  const centre = 2 * width - 1;
  return value + smoothEdge(phase, step) - smoothEdge((phase - width + 1) % 1, step) - centre;
}

/** Rounds off the jump at phase 0 (PolyBLEP). A sharp one rings at frequencies that are not there. */
function smoothEdge(phase: number, step: number) {
  if (phase < step) return -((1 - phase / step) ** 2);
  if (phase > 1 - step) return (1 - (1 - phase) / step) ** 2;
  return 0;
}

/** From -1 to 1 and the same every time, so a sound never changes between visits. */
function createRandom(seed = 0) {
  let state = 0x2545f491 + seed;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return state / 2 ** 31;
  };
}

/** Scales the samples in place so that the loudest one is `peak`. */
export function normalise(samples: Float32Array, peak: number) {
  const loudest = samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
  if (loudest > 0) samples.forEach((sample, i) => (samples[i] = (sample / loudest) * peak));
}

const SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** `A4` to 69, `Bb4` to 70, `C#5` to 73. */
export function pitchOf(name: string) {
  const [, letter = '', accidental, octave] = /^([A-G])([#b]?)(\d)$/.exec(name) ?? [];
  const semitone = SEMITONES[letter];
  if (semitone === undefined) throw new Error(`Unknown note "${name}"`);
  const shift = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0;
  return 12 * (Number(octave) + 1) + semitone + shift;
}

export const frequencyOf = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);
