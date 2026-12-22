import { addNote, frequencyOf, normalise, pitchOf, SAMPLE_RATE, type Note } from './synth.js';

export type TrackName = 'town' | 'outlands' | 'dungeon' | 'boss';

/** How an instrument plays: everything about a note but its pitch and time. */
type Instrument = Pick<Note, 'wave' | 'volume' | 'decay' | 'vibrato'>;

interface Section {
  /** One per bar: a root, with `m` for minor. */
  chords: string;
  /** Bars between `|`, steps between spaces: a note, `-` to hold it or `.` for silence. */
  melody: string;
}

/**
 * A bar is a row of equal steps. Bass and arpeggio are patterns of one bar that follow the chord:
 * a number is a note of it (0 the root, 1 the third, 2 the fifth, 3 the next root and so on).
 */
export interface Track {
  /** In seconds. */
  step: number;
  bass: string;
  arpeggio: string;
  /** `k` is a kick, `s` a snare, `h` a hi-hat. */
  drums: string;
  lead: Instrument;
  sections: Section[];
}

const PEAK = 0.5;
const BASS: Instrument = { wave: 'triangle', volume: 0.5, decay: 0.8 };
const ARPEGGIO: Instrument = { wave: 'pulse', volume: 0.09, decay: 0.16 };
/** Repeats of the melody and arpeggio, which make the place sound empty. */
const ECHOES = [
  { steps: 3, volume: 0.32 },
  { steps: 6, volume: 0.12 },
];
const DRUMS: Record<string, Omit<Note, 'at'>> = {
  k: { wave: 'triangle', frequency: 150, slideTo: 40, seconds: 0.14, volume: 0.6, decay: 0.08 },
  s: { wave: 'noise', frequency: 7000, seconds: 0.12, volume: 0.22, decay: 0.04 },
  h: { wave: 'noise', frequency: 12_000, seconds: 0.04, volume: 0.08, decay: 0.012 },
};

/** A tired waltz. */
const TOWN_A = [
  'A4 - D5 - E5 F5 | G5 - F5 - D5 -  | E5 - - - C5 -  | F5 - C5 - A4 -',
  'Dm Gm C F',
] as const;
const TOWN_A_END: Section = {
  chords: `${TOWN_A[1]} Bb A Dm Dm`,
  melody: `${TOWN_A[0]} | D5 - F5 - D5 - | E5 - C#5 - A4 - | D5 - - - - - | . . . . . .`,
};

/** A fast riff over a driving bass. */
const BOSS_A: Section = {
  chords: 'Dm Dm Bb A Dm Dm Gm A',
  melody: `D5 . D5 . F5 - E5 D5 | A5 - - - F5 - D5 -    | Bb5 - A5 - F5 - D5 - | E5 - C#5 - A4 - . .
         | D5 . D5 . F5 - E5 D5 | A5 - - - D6 - - -     | Bb5 - G5 - D5 - G5 - | A5 - - - C#5 - E5 -`,
};

export const TRACKS: Record<TrackName, Track> = {
  town: {
    step: 0.3,
    bass: '0 - - 2 - .',
    arpeggio: '. 1 2 3 2 1',
    drums: 'k . h . h .',
    lead: { wave: 'triangle', volume: 0.34, decay: 1.2, vibrato: true },
    sections: [
      {
        chords: `${TOWN_A[1]} Bb Gm A A`,
        melody: `${TOWN_A[0]} | Bb4 - D5 - F5 - | D5 - Bb4 - G4 - | A4 - C#5 - E5 - | A4 - - - . .`,
      },
      TOWN_A_END,
      {
        chords: 'F C Dm Am Bb F Gm A',
        melody: `C5 - F5 - A5 -   | G5 - E5 - C5 - | F5 - E5 - D5 -  | E5 - - - C5 -
               | D5 - F5 - Bb5 -  | A5 - F5 - C5 - | D5 - Bb4 - G4 - | A4 - C#5 - E5 G5`,
      },
      TOWN_A_END,
    ],
  },
  /** Slow and wide, with room for the wind. */
  outlands: {
    step: 0.3125,
    bass: '0 - - - 2 - 0 -',
    arpeggio: '0 2 3 4 3 2 1 2',
    drums: 'k . . . . . h .',
    lead: { wave: 'square', volume: 0.15, decay: 1, vibrato: true },
    sections: [
      {
        chords: 'Am Am F G Am C F E',
        melody: `E5 - - - D5 - C5 - | A4 - - - - - . .   | C5 - - - A4 - F4 - | B4 - - - D5 - - -
               | E5 - - - G5 - E5 - | E5 - D5 - C5 - - - | A4 - C5 - F5 - - - | E5 - - - G#4 - B4 -`,
      },
      {
        chords: 'Dm Am Bb F Dm Am E E',
        melody: `F5 - - - E5 - D5 - | C5 - - - E5 - - - | D5 - - - F5 - Bb5 - | A5 - - - F5 - C5 -
               | D5 - F5 - A5 - - - | E5 - - - C5 - A4 - | B4 - - - E5 - - -  | G#4 - - - - - . .`,
      },
      {
        chords: 'Am G F E Am G F E',
        melody: `. . . . E4 - A4 - | B4 - - - G4 - - - | A4 - - - C5 - - - | B4 - - - - - - -
               | . . . . A4 - C5 - | D5 - - - B4 - - - | C5 - - - A4 - - - | G#4 - - - B4 - - -`,
      },
    ],
  },
  /** Barely moving, with long silences. */
  dungeon: {
    step: 0.375,
    bass: '0 - - - - - 0 -',
    arpeggio: '0 . 2 . 1 . . .',
    drums: 'k k . . . . . .',
    lead: { wave: 'triangle', volume: 0.32, decay: 1.8, vibrato: true },
    sections: [
      {
        chords: 'Em Em F Em Am Em F Em',
        melody: `B4 - - - - - - -  | . . . . G4 - E4 - | F4 - - - A4 - - -  | E4 - - - - - . .
               | C5 - - - - - A4 - | B4 - - - - - - -  | C5 - - - A4 - F4 - | E4 - - - . . . .`,
      },
      {
        chords: 'Em C F Em Am Dm F Em',
        melody: `. . . . E4 - G4 -  | C5 - - - - - G4 -  | A4 - - - - - C5 -  | B4 - - - - - - -
               | A4 - - - C5 - E5 - | D5 - - - A4 - F4 - | F4 - - - A4 - C5 - | B4 - - - E4 - - -`,
      },
    ],
  },
  boss: {
    step: 0.2,
    bass: '0 0 3 0 0 0 3 2',
    arpeggio: '0 1 2 3 2 3 2 1',
    drums: 'k h s h k k s h',
    lead: { wave: 'square', volume: 0.17, decay: 0.9, vibrato: true },
    sections: [
      BOSS_A,
      {
        chords: 'Bb C Dm Dm Bb C A A',
        melody: `F5 - - - D5 - F5 -  | G5 - - - E5 - G5 - | A5 - - - F5 - D5 -  | A4 - D5 - F5 - A5 -
               | Bb5 - - - F5 - D5 - | C6 - - - G5 - E5 - | C#5 - E5 - A5 - - - | G5 - E5 - C#5 - A4 -`,
      },
      BOSS_A,
      {
        chords: 'Dm Eb Dm Eb Gm Eb A A',
        melody: `D4 - - - A4 - - -   | Bb4 - - - G4 - Eb4 -  | D4 - F4 - A4 - D5 -   | Eb5 - - - Bb4 - - -
               | D5 - - - Bb4 - G4 - | G4 - Bb4 - Eb5 - - -  | E5 - C#5 - A4 - C#5 - | E5 - A5 - G5 - E5 -`,
      },
    ],
  },
};

const split = (row: string) => row.trim().split(/\s+/);

/** One bar of a voice: which step each note starts at and how many steps it lasts. */
function notesOf(bar: string) {
  const notes: { symbol: string; start: number; steps: number }[] = [];
  let held = false;
  split(bar).forEach((symbol, start) => {
    const last = notes.at(-1);
    if (symbol === '-' && last && held) last.steps++;
    else if (symbol === '-') throw new Error(`Nothing to hold in "${bar}"`);
    else if (symbol !== '.') notes.push({ symbol, start, steps: 1 });
    held = symbol !== '.';
  });
  return notes;
}

/** The pitch of a note of the chord. Its root is in the given octave. */
export function chordNote(chord: string, octave: number, index: number) {
  const minor = chord.endsWith('m');
  const intervals = [0, minor ? 3 : 4, 7];
  const root = pitchOf(`${minor ? chord.slice(0, -1) : chord}${octave}`);
  return root + (intervals[index % 3] ?? 0) + 12 * Math.floor(index / 3);
}

/** Checks the track and lists its bars. */
export function barsOf({ sections, bass }: Track) {
  const steps = split(bass).length;
  return sections.flatMap(({ chords, melody }) => {
    const bars = melody.split('|');
    const names = split(chords);
    if (bars.length !== names.length)
      throw new Error(`${names.length} chords for ${bars.length} bars`);
    return bars.map((bar, i) => {
      if (split(bar).length !== steps) throw new Error(`Not ${steps} steps: "${bar}"`);
      return { chord: names[i] as string, melody: bar };
    });
  });
}

/** Computes the whole track. Its end leads back to its start without a gap. */
export function renderTrack(name: TrackName): Float32Array<ArrayBuffer> {
  const track = TRACKS[name];
  const bars = barsOf(track);
  const barSeconds = split(track.bass).length * track.step;
  const length = Math.round(bars.length * barSeconds * SAMPLE_RATE);
  /** The melody and arpeggio, which echo. Echoes would blur the bass and drums. */
  const upper = new Float32Array(length);
  const samples = new Float32Array(length);

  bars.forEach(({ chord, melody }, bar) => {
    const play = (
      into: Float32Array,
      row: string,
      instrument: Instrument,
      pitch: (symbol: string) => number,
    ) => {
      for (const { symbol, start, steps } of notesOf(row))
        addNote(into, {
          ...instrument,
          frequency: frequencyOf(pitch(symbol)),
          at: bar * barSeconds + start * track.step,
          seconds: steps * track.step,
        });
    };
    play(upper, melody, track.lead, pitchOf);
    play(upper, track.arpeggio, ARPEGGIO, (index) => chordNote(chord, 4, Number(index)));
    play(samples, track.bass, BASS, (index) => chordNote(chord, 2, Number(index)));
    for (const { symbol, start } of notesOf(track.drums)) {
      const drum = DRUMS[symbol];
      if (!drum) throw new Error(`Unknown drum "${symbol}"`);
      addNote(samples, { ...drum, at: bar * barSeconds + start * track.step });
    }
  });

  const echoes = ECHOES.map(({ steps, volume }) => ({
    delay: Math.round(steps * track.step * SAMPLE_RATE),
    volume,
  }));
  for (let i = 0; i < length; i++) {
    let sum = (samples[i] ?? 0) + (upper[i] ?? 0);
    for (const { delay, volume } of echoes)
      sum += (upper[(i - delay + length) % length] ?? 0) * volume;
    samples[i] = sum;
  }
  normalise(samples, PEAK);
  return samples;
}
