import type { MonsterName } from '@damn/shared';
import { SAMPLE_RATE, type Note, type Wave } from './synth.js';

/** What a monster sounds like. Being hurt is heard all the time, so it is short. */
export interface Voice {
  hurt: Note[];
  death: Note[];
  /** Evens out voices that sound louder or quieter than their loudest sample. 1 when left out. */
  volume?: number;
}

/** A sound that slides from one frequency to another. */
const slide = (
  wave: Wave,
  frequency: number,
  slideTo: number,
  seconds: number,
  volume: number,
  more: Partial<Note> = {},
): Note => ({ wave, frequency, slideTo, at: 0, seconds, volume, ...more });

/** The same notes later. */
const after = (at: number, ...notes: Note[]) =>
  notes.map((note) => ({ ...note, at: note.at + at }));

/** A short sound a few times in a row, each at its own frequency. */
const series = (wave: Wave, frequencies: number[], step: number, volume: number, bend = 1) =>
  frequencies.map((frequency, i) =>
    slide(wave, frequency, frequency * bend, step * 1.5, volume, { at: i * step, decay: step }),
  );

/** Shapes of a throat: narrow ones croak and moan, wide ones bark and roar. */
const NARROW = [260, 640, 1500];
const HOLLOW = [310, 560, 1300];
const WIDE = [420, 850, 1700];
const SHARP = [680, 1200, 2100];

/** What comes out of a throat. Even a small monster rattles rather than sings. */
const growl = (
  throat: number[],
  frequency: number,
  slideTo: number,
  seconds: number,
  volume: number,
  more: Partial<Note> = {},
) => slide('growl', frequency, slideTo, seconds, volume, { resonances: throat, ...more });
/** Breath without a voice. */
const breath = (throat: number[], seconds: number, volume: number, more: Partial<Note> = {}) =>
  slide('noise', SAMPLE_RATE, SAMPLE_RATE, seconds, volume, { resonances: throat, ...more });
/** Short growls one after another, like barks, sobs or laughter. */
const barks = (throat: number[], frequencies: number[], step: number, volume: number, bend = 0.8) =>
  frequencies.map((frequency, i) =>
    growl(throat, frequency, frequency * bend, step * 1.3, volume, { at: i * step, decay: step }),
  );

// What the bodies are made of
const flesh = (volume = 0.7) => breath([520, 240], 0.09, volume, { decay: 0.03, opening: 0.5 });
const thud = (seconds = 0.25, volume = 1) => slide('triangle', 110, 34, seconds, volume);
const splash = (seconds = 0.12, volume = 0.6) =>
  breath([1100, 480], seconds, volume, { decay: seconds / 2, opening: 0.4 });
/** Rising blips. */
const bubbles = (frequencies: number[], step = 0.07, volume = 0.7) =>
  series('triangle', frequencies, step, volume, 1.7);
/** Dry clicks, like bones that fall on each other. */
const rattle = (frequencies: number[], step = 0.05, volume = 1) =>
  series('noise', frequencies, step, volume).map((note, i) => ({
    ...note,
    frequency: SAMPLE_RATE,
    slideTo: SAMPLE_RATE,
    resonances: [frequencies[i] as number, (frequencies[i] as number) * 2.3],
    decay: 0.014,
  }));
/** Hollow knocks. */
const knock = (frequencies: number[], step = 0.07, volume = 1.2) =>
  series('triangle', frequencies, step, volume, 0.75).map((note) => ({ ...note, decay: 0.03 }));
const rustle = (seconds: number, volume = 0.6) =>
  breath([1500, 800], seconds, volume, { decay: seconds / 2, tremble: 24, opening: 0.6 });
const crackle = (seconds: number, volume = 0.7) =>
  slide('noise', 2600, 700, seconds, volume, {
    resonances: [900, 420],
    decay: seconds / 2,
    tremble: 38,
  });
/** The parts do not fit together, which is what makes it metal. */
const clang = (frequency: number, seconds: number, volume = 0.5) =>
  [1, 1.41, 2.76].map((ratio) =>
    slide('triangle', frequency * ratio, frequency * ratio, seconds, volume / ratio, {
      decay: seconds / 3,
    }),
  );

/** The same voice from a body of another size. A big one is deeper and slower. */
function resize({ hurt, death, ...rest }: Voice, size: number): Voice {
  const change = (notes: Note[], stretch: number) =>
    notes.map((note) => ({
      ...note,
      frequency: note.frequency / size,
      slideTo: (note.slideTo ?? note.frequency) / size,
      ...(note.resonances && { resonances: note.resonances.map((value) => value / size) }),
      at: note.at * stretch,
      seconds: note.seconds * stretch,
      ...(note.decay && { decay: note.decay * stretch }),
      ...(note.tremble && { tremble: note.tremble / stretch }),
    }));
  // Less than the pitch, or a big monster would still groan from the previous hit.
  return { ...rest, hurt: change(hurt, size ** 0.4), death: change(death, size ** 0.7) };
}
const GREAT = 1.45;
const LESSER = 0.68;

/** Moans from an empty throat. */
const ghoul: Voice = {
  hurt: [flesh(), growl(HOLLOW, 92, 64, 0.24, 1, { tremble: 15 })],
  death: [
    flesh(),
    growl(HOLLOW, 100, 42, 0.7, 1, { opening: 0.6 }),
    ...after(0.55, thud(0.22), flesh(0.5)),
  ],
};
/** Snarls, and whines hoarsely when it dies. */
const wolf: Voice = {
  hurt: [
    flesh(0.5),
    growl(WIDE, 105, 150, 0.08, 0.9, { opening: 1.4 }),
    ...after(0.06, growl(WIDE, 150, 78, 0.18, 1, { opening: 0.7 })),
  ],
  death: [
    flesh(0.5),
    growl(WIDE, 100, 190, 0.14, 1, { opening: 1.4 }),
    ...after(0.12, growl(WIDE, 190, 62, 0.55, 1, { decay: 0.4, opening: 0.55 })),
    ...after(0.55, thud(0.18, 0.7)),
  ],
};
/** Croaks, and bursts when it dies. */
const toad: Voice = {
  hurt: [flesh(0.4), growl(NARROW, 74, 96, 0.22, 1, { tremble: 26, opening: 1.3 })],
  death: [
    growl(NARROW, 90, 52, 0.45, 1, { tremble: 20 }),
    ...after(0.4, splash(0.3, 0.9), ...bubbles([180, 240, 150], 0.08)),
  ],
};
/** Bone that crackles, and goes out with a hiss. */
const emberSkull: Voice = {
  volume: 1.2,
  hurt: [...rattle([820, 620]), crackle(0.2)],
  death: [
    ...rattle([900, 760, 600, 470], 0.07),
    growl(HOLLOW, 120, 45, 0.45, 0.7),
    ...after(0.2, breath([1500, 700], 0.6, 0.7, { decay: 0.22, opening: 0.4 })),
  ],
};
/** A devil that grunts and bleats like a goat. */
const bies: Voice = {
  hurt: [flesh(0.5), growl(WIDE, 100, 76, 0.24, 1, { tremble: 17, opening: 0.8 })],
  death: [
    growl(WIDE, 132, 112, 0.3, 0.9, { tremble: 14 }),
    ...after(0.28, growl(WIDE, 112, 40, 0.6, 1, { tremble: 19, opening: 0.5 }), crackle(0.4, 0.5)),
  ],
};
/** Screeches hoarsely on two notes that grate on each other. */
const striga: Voice = {
  hurt: [
    flesh(0.4),
    growl(SHARP, 215, 140, 0.22, 0.8, { opening: 0.75 }),
    growl(SHARP, 168, 118, 0.22, 0.6, { opening: 0.75 }),
  ],
  death: [
    growl(SHARP, 160, 250, 0.16, 0.8, { opening: 1.25 }),
    growl(SHARP, 128, 196, 0.16, 0.6, { opening: 1.25 }),
    ...after(
      0.14,
      growl(SHARP, 250, 70, 0.7, 0.8, { opening: 0.45 }),
      growl(SHARP, 196, 58, 0.7, 0.6, { tremble: 17, opening: 0.45 }),
    ),
  ],
};
/** Whispers behind its mask, which cracks in the end. */
const mora: Voice = {
  hurt: [breath(HOLLOW, 0.25, 1, { tremble: 14, opening: 1.4 }), growl(HOLLOW, 118, 86, 0.25, 0.6)],
  death: [
    breath(HOLLOW, 0.5, 1, { tremble: 11, opening: 1.7 }),
    growl(HOLLOW, 90, 150, 0.45, 0.7, { opening: 1.4 }),
    ...after(0.43, breath([1300, 600], 0.1, 1, { decay: 0.03 }), ...rattle([1100, 900, 720])),
    ...after(0.47, growl(HOLLOW, 140, 48, 0.45, 0.9, { opening: 0.6 })),
  ],
};
/** Sobs. */
const likho: Voice = {
  hurt: [flesh(0.3), ...barks(HOLLOW, [128, 108], 0.12, 1)],
  death: [
    ...barks(HOLLOW, [125, 134, 120], 0.14, 1),
    ...after(0.43, growl(HOLLOW, 140, 46, 0.65, 1, { tremble: 8, opening: 0.7 })),
  ],
};

/** Every monster sounds like it looks: what it is made of, and what comes out of its mouth. */
export const VOICES: Record<MonsterName, Voice> = {
  // Meadows
  /** Gurgles with its lungs full of water. */
  drowner: {
    hurt: [splash(), growl(NARROW, 88, 62, 0.22, 1, { tremble: 24 }), ...bubbles([190, 260])],
    death: [
      splash(0.25),
      growl(NARROW, 96, 40, 0.65, 1, { tremble: 17, opening: 0.7 }),
      ...after(0.2, ...bubbles([260, 200, 240, 160, 130], 0.1)),
    ],
  },
  ghoul,
  'great-ghoul': resize(ghoul, GREAT),
  'lesser-ghoul': resize(ghoul, LESSER),
  /** Caws. */
  raven: {
    volume: 0.8,
    hurt: [growl(SHARP, 185, 140, 0.17, 1, { opening: 0.8 }), breath(SHARP, 0.12, 0.3)],
    death: [
      growl(SHARP, 195, 150, 0.15, 1, { opening: 0.8 }),
      ...after(0.18, growl(SHARP, 170, 72, 0.36, 1, { opening: 0.55 })),
      // The wings flap for the last time.
      ...after(0.16, flesh(0.6), ...after(0.1, flesh(0.5)), ...after(0.2, flesh(0.4))),
    ],
  },
  /** Has no voice, only straw and a pole that breaks. */
  scarecrow: {
    hurt: [rustle(0.2, 0.9), ...knock([240])],
    death: [
      rustle(0.7, 0.9),
      ...knock([280, 220, 170], 0.09),
      ...after(0.3, breath([700, 1400], 0.12, 1, { decay: 0.03 }), ...knock([130, 95], 0.12)),
    ],
  },
  /** Hisses through its fangs, and turns into bats and dust. */
  upir: {
    hurt: [
      breath([1400, 800], 0.22, 0.5, { decay: 0.1, opening: 0.7 }),
      growl(WIDE, 112, 80, 0.24, 1),
    ],
    death: [
      growl(WIDE, 125, 44, 0.8, 1, { tremble: 9, opening: 0.6 }),
      breath([1400, 800], 0.9, 0.5, { decay: 0.4, opening: 0.4 }),
      ...after(0.45, ...barks(SHARP, [260, 300, 270, 320, 280], 0.09, 0.4, 1.2)),
    ],
  },

  // Deepwood
  wolf,
  'great-wolf': resize(wolf, GREAT),
  'lesser-wolf': resize(wolf, LESSER),
  /** Belches like a wet mushroom, and bursts into spores. */
  toadstool: {
    hurt: [
      slide('triangle', 190, 330, 0.11, 0.7),
      growl(NARROW, 110, 170, 0.13, 0.8, { opening: 1.5 }),
    ],
    death: [
      growl(NARROW, 110, 210, 0.16, 1, { opening: 1.6 }),
      ...after(
        0.15,
        slide('triangle', 190, 50, 0.16, 1.2),
        breath([900, 1700], 0.5, 0.8, { decay: 0.16, opening: 1.4 }),
      ),
    ],
  },
  /** A stump: knocks and creaks, and falls like a tree. */
  leshy: {
    hurt: [...knock([240, 180]), growl(WIDE, 44, 62, 0.24, 0.9)],
    death: [
      growl(WIDE, 38, 72, 0.45, 1, { opening: 1.3 }),
      ...after(0.4, breath([800, 1500], 0.12, 1, { decay: 0.04 }), ...knock([280, 210, 150])),
      ...after(0.6, thud(0.3, 1.2), rustle(0.35)),
    ],
  },
  /** Bellows like a stag from under its leaves. */
  borovoy: {
    hurt: [
      ...knock([340, 260], 0.05, 0.8),
      growl(HOLLOW, 78, 104, 0.24, 1, { opening: 1.2 }),
      rustle(0.15, 0.4),
    ],
    death: [
      growl(HOLLOW, 80, 135, 0.28, 1, { opening: 1.4 }),
      ...after(0.26, growl(HOLLOW, 135, 42, 0.75, 1, { tremble: 10, opening: 0.6 })),
      ...after(0.75, ...knock([340, 260, 200], 0.08), rustle(0.5, 0.7), thud(0.3)),
    ],
  },
  /** Growls, and howls one last time. */
  werewolf: {
    hurt: [flesh(), growl(WIDE, 78, 52, 0.28, 1, { opening: 0.75 })],
    death: [
      growl(WIDE, 72, 56, 0.32, 1),
      ...after(
        0.28,
        growl(HOLLOW, 95, 185, 0.3, 0.9, { opening: 1.3 }),
        growl(HOLLOW, 185, 172, 0.42, 0.9, { at: 0.28 }),
        growl(HOLLOW, 172, 52, 0.55, 0.9, { at: 0.68, opening: 0.6 }),
      ),
      ...after(1.35, thud(0.35, 1.2)),
    ],
  },

  // Mire
  /** Clucks like a hen with a sore throat. */
  kikimora: {
    hurt: [
      growl(SHARP, 170, 130, 0.07, 1),
      ...after(0.08, growl(SHARP, 140, 205, 0.13, 1, { opening: 1.2 })),
    ],
    death: [
      ...barks(SHARP, [170, 155, 175], 0.09, 1),
      ...after(0.28, growl(SHARP, 165, 240, 0.12, 1, { opening: 1.2 })),
      ...after(
        0.38,
        growl(SHARP, 240, 75, 0.36, 1, { tremble: 19, opening: 0.55 }),
        rustle(0.3, 0.4),
      ),
    ],
  },
  /** A cold flame that hums like thick glass, and is blown out. */
  wisp: {
    hurt: [
      slide('triangle', 520, 600, 0.22, 1, { decay: 0.1 }),
      slide('triangle', 780, 890, 0.22, 0.4, { decay: 0.07 }),
      breath(HOLLOW, 0.2, 0.4, { decay: 0.08 }),
    ],
    death: [
      slide('triangle', 640, 170, 0.7, 0.8, { tremble: 13 }),
      slide('triangle', 960, 250, 0.7, 0.3, { tremble: 13 }),
      breath(HOLLOW, 0.6, 0.8, { decay: 0.3, opening: 1.8 }),
    ],
  },
  toad,
  'great-toad': resize(toad, GREAT),
  'lesser-toad': resize(toad, LESSER),
  /** Bubbles deep in its belly. */
  vodyanoy: {
    hurt: [splash(), growl(NARROW, 60, 45, 0.27, 1, { tremble: 18 }), ...bubbles([130, 175])],
    death: [
      growl(NARROW, 68, 30, 0.9, 1, { tremble: 13, opening: 0.7 }),
      ...bubbles([170, 130, 190, 115, 150, 95], 0.12),
      ...after(0.75, splash(0.5, 1), thud(0.3)),
    ],
  },
  /** Cackles even when it hurts. */
  'bog-hag': {
    hurt: barks(WIDE, [165, 135], 0.11, 1),
    death: [
      ...barks(WIDE, [140, 152, 166, 182, 198], 0.11, 1),
      ...after(0.55, growl(WIDE, 205, 50, 0.75, 1, { tremble: 15, opening: 0.55 })),
      ...after(0.95, splash(0.4), ...bubbles([200, 160, 125], 0.1)),
    ],
  },

  // Cinderlands
  striga,
  /** Sighs like hot wind, and drops the sickle. */
  'noon-witch': {
    hurt: [breath(WIDE, 0.24, 0.8, { opening: 0.7 }), growl(WIDE, 150, 108, 0.24, 0.6)],
    death: [
      growl(WIDE, 130, 175, 0.2, 0.8, { opening: 1.3 }),
      ...after(0.18, growl(WIDE, 175, 58, 0.65, 0.8, { tremble: 9, opening: 0.6 })),
      breath(WIDE, 0.8, 0.7, { opening: 0.6 }),
      ...after(0.62, ...clang(680, 0.3, 0.5)),
    ],
  },
  'ember-skull': emberSkull,
  'great-ember-skull': resize(emberSkull, GREAT),
  'lesser-ember-skull': resize(emberSkull, LESSER),
  /** Roars and spits fire. */
  zmey: {
    hurt: [growl(WIDE, 84, 56, 0.28, 1, { opening: 0.7 }), crackle(0.24, 0.6)],
    death: [
      growl(WIDE, 70, 118, 0.22, 1, { opening: 1.4 }),
      ...after(0.2, growl(WIDE, 118, 32, 0.95, 1, { opening: 0.45 }), crackle(0.9, 0.8)),
      ...after(1, thud(0.35, 1.4)),
    ],
  },
  /** An anvil with a grunt. */
  'ash-smith': {
    hurt: [...clang(390, 0.24, 0.6), growl(HOLLOW, 72, 52, 0.22, 1)],
    death: [
      growl(HOLLOW, 80, 32, 0.9, 1, { tremble: 16, opening: 0.7 }),
      crackle(0.8, 0.5),
      // The hammer falls, and bounces once.
      ...after(0.75, thud(0.3, 1.2), ...clang(340, 0.6, 0.8)),
      ...after(1, ...clang(365, 0.4, 0.4)),
    ],
  },

  // Blacklands
  bies,
  'great-bies': resize(bies, GREAT),
  mora,
  'great-mora': resize(mora, GREAT),
  likho,
  'great-likho': resize(likho, GREAT),
  /** Bones, and the crown that rolls away. */
  koshchei: {
    hurt: [...rattle([700, 540, 620], 0.045), growl(HOLLOW, 58, 46, 0.22, 0.9)],
    death: [
      growl(HOLLOW, 74, 36, 0.7, 1, { tremble: 12 }),
      ...after(0.3, ...rattle([800, 640, 740, 540, 600, 440, 340], 0.065, 1.1)),
      ...after(0.75, ...clang(620, 0.45, 0.5)),
      ...after(0.95, ...clang(690, 0.35, 0.3)),
    ],
  },
  /** Bones that echo in an empty shrine. */
  'bone-priest': {
    hurt: [...rattle([480, 370]), ...knock([190], 0.12, 1), growl(NARROW, 66, 54, 0.2, 0.5)],
    death: [
      // A chant that falls apart.
      growl(NARROW, 73, 69, 0.6, 0.9),
      slide('triangle', 110, 104, 0.6, 0.7),
      ...after(0.55, growl(NARROW, 69, 30, 0.8, 1, { tremble: 10, opening: 0.7 })),
      ...after(0.6, ...rattle([620, 480, 560, 410, 470, 330, 280, 230], 0.085, 1)),
    ],
  },

  // Bosses
  /** The deepest gurgle of all, and his anchor hits the floor. */
  'drowner-king': {
    hurt: [
      splash(0.16),
      growl([240, 560, 1300], 50, 36, 0.3, 1, { tremble: 20 }),
      ...bubbles([105, 145], 0.08),
    ],
    death: [
      growl([240, 560, 1300], 60, 42, 0.6, 1, { opening: 1.4 }),
      ...after(0.55, growl([340, 780, 1800], 54, 24, 1.1, 1, { tremble: 11, opening: 0.5 })),
      ...after(0.3, ...bubbles([150, 115, 170, 100, 135, 85, 115, 75], 0.15, 0.6)),
      ...after(1.3, thud(0.5, 1.6), splash(0.8, 1.1), ...clang(210, 0.8, 0.7)),
    ],
  },
  /** The screech of the strigas from a far bigger throat. */
  'striga-mother': {
    hurt: resize(striga, GREAT).hurt,
    death: [
      growl(WIDE, 90, 170, 0.32, 0.9, { opening: 1.4 }),
      growl(WIDE, 70, 130, 0.32, 0.7, { opening: 1.4 }),
      ...after(
        0.3,
        growl(SHARP, 170, 145, 0.5, 0.9),
        growl(SHARP, 130, 112, 0.5, 0.7, { tremble: 17 }),
      ),
      ...after(
        0.78,
        growl(SHARP, 145, 34, 1, 0.9, { opening: 0.4 }),
        growl(SHARP, 112, 28, 1, 0.7, { tremble: 13, opening: 0.4 }),
      ),
      ...after(1.6, thud(0.4, 1.4)),
    ],
  },
  'lesser-striga': resize(striga, LESSER),
  /** A devil in a ring of stone, which falls apart. */
  'well-bies': {
    hurt: [
      ...knock([160, 120], 0.06, 1),
      growl([300, 680, 1400], 56, 40, 0.3, 1, { tremble: 18 }),
      flesh(0.5),
    ],
    death: [
      growl([300, 680, 1400], 58, 92, 0.38, 1, { opening: 1.5 }),
      ...after(0.36, growl([450, 1000, 2000], 92, 22, 1.4, 1, { opening: 0.4 })),
      ...after(0.6, ...knock([200, 155, 175, 120, 140, 100, 85], 0.14, 1.2)),
      ...after(0.6, breath([420, 200], 1.4, 0.9, { decay: 0.7, opening: 0.5 })),
      ...after(1.6, thud(0.5, 1.8)),
    ],
  },
};
