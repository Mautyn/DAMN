import type { MonsterName } from '@damn/shared';
import type { Note, Wave } from './synth.js';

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

// What the bodies are made of
const flesh = (volume = 0.7) => slide('noise', 1800, 500, 0.09, volume, { decay: 0.03 });
const thud = (seconds = 0.25, volume = 1) => slide('triangle', 130, 38, seconds, volume);
const splash = (seconds = 0.12, volume = 0.6) =>
  slide('noise', 4500, 900, seconds, volume, { decay: seconds / 2 });
/** Rising blips. */
const bubbles = (frequencies: number[], step = 0.07, volume = 0.9) =>
  series('triangle', frequencies, step, volume, 1.7);
/** Dry clicks, like bones that fall on each other. */
const rattle = (frequencies: number[], step = 0.05, volume = 0.8) =>
  series('pulse', frequencies, step, volume, 0.8).map((note) => ({ ...note, decay: 0.015 }));
/** Hollow knocks. */
const knock = (frequencies: number[], step = 0.07, volume = 1.2) =>
  series('triangle', frequencies, step, volume, 0.75).map((note) => ({ ...note, decay: 0.03 }));
const rustle = (seconds: number, volume = 0.6) =>
  slide('noise', 11_000, 6000, seconds, volume, { decay: seconds / 2, tremble: 24 });
const crackle = (seconds: number, volume = 0.7) =>
  slide('noise', 6000, 1500, seconds, volume, { decay: seconds / 2, tremble: 38 });
/** The parts do not fit together, which is what makes it metal. */
const clang = (frequency: number, seconds: number, volume = 0.5) =>
  [1, 1.41, 2.76].map((ratio) =>
    slide('pulse', frequency * ratio, frequency * ratio, seconds, volume / ratio, {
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
  hurt: [flesh(), slide('square', 150, 105, 0.2, 0.7, { tremble: 30 })],
  death: [
    flesh(),
    slide('square', 165, 58, 0.6, 0.7, { tremble: 22 }),
    ...after(0.5, thud(0.22), flesh(0.5)),
  ],
};
/** Yelps, and whines when it dies. */
const wolf: Voice = {
  hurt: [
    flesh(0.5),
    slide('pulse', 520, 880, 0.06, 0.7),
    ...after(0.05, slide('pulse', 880, 390, 0.12, 0.7)),
  ],
  death: [
    flesh(0.5),
    slide('pulse', 480, 940, 0.09, 0.7),
    ...after(0.08, slide('pulse', 940, 260, 0.5, 0.7, { decay: 0.35 })),
    ...after(0.5, thud(0.18, 0.7)),
  ],
};
/** Croaks, and bursts when it dies. */
const toad: Voice = {
  hurt: [flesh(0.4), slide('pulse', 170, 240, 0.18, 1, { tremble: 34 })],
  death: [
    slide('pulse', 210, 120, 0.4, 1, { tremble: 26 }),
    ...after(0.36, splash(0.3, 0.9), ...bubbles([260, 340, 220], 0.08)),
  ],
};
/** Bone that crackles, and goes out with a hiss. */
const emberSkull: Voice = {
  volume: 1.4,
  hurt: [...rattle([1250, 950]), crackle(0.18)],
  death: [
    ...rattle([1400, 1150, 900, 700], 0.07),
    slide('triangle', 420, 90, 0.4, 0.7),
    ...after(0.2, slide('noise', 10_000, 2500, 0.55, 0.7, { decay: 0.2 })),
  ],
};
/** A devil that grunts and bleats like a goat. */
const bies: Voice = {
  hurt: [flesh(0.5), slide('square', 230, 165, 0.2, 0.8, { tremble: 19 })],
  death: [
    slide('square', 310, 250, 0.3, 0.7, { tremble: 15 }),
    ...after(0.28, slide('square', 240, 62, 0.5, 0.9, { tremble: 24 }), crackle(0.4, 0.5)),
  ],
};
/** Shrieks on two notes that grate on each other. */
const striga: Voice = {
  hurt: [flesh(0.4), slide('pulse', 1050, 760, 0.16, 0.6), slide('pulse', 1125, 800, 0.16, 0.4)],
  death: [
    slide('pulse', 820, 1350, 0.14, 0.6),
    slide('pulse', 870, 1440, 0.14, 0.4),
    ...after(
      0.13,
      slide('pulse', 1350, 280, 0.6, 0.6, { tremble: 17 }),
      slide('pulse', 1440, 296, 0.6, 0.4),
    ),
  ],
};
/** Whispers behind its mask, which cracks in the end. */
const mora: Voice = {
  hurt: [
    slide('triangle', 520, 370, 0.2, 1, { tremble: 16 }),
    slide('triangle', 551, 392, 0.2, 0.8, { tremble: 16 }),
  ],
  death: [
    slide('triangle', 390, 780, 0.45, 1, { tremble: 11 }),
    slide('triangle', 413, 827, 0.45, 0.8, { tremble: 11 }),
    ...after(
      0.43,
      slide('noise', 9000, 3000, 0.1, 1, { decay: 0.03 }),
      ...rattle([2100, 1700, 1400]),
    ),
    ...after(0.45, slide('triangle', 600, 150, 0.4, 0.8, { tremble: 11 })),
  ],
};
/** Sobs. */
const likho: Voice = {
  volume: 0.6,
  hurt: [
    flesh(0.3),
    slide('square', 340, 270, 0.09, 0.7),
    ...after(0.1, slide('square', 300, 220, 0.12, 0.7)),
  ],
  death: [
    ...series('square', [330, 350, 320], 0.13, 0.7, 0.8),
    ...after(0.4, slide('square', 370, 95, 0.6, 0.8, { tremble: 8 })),
  ],
};

/** Every monster sounds like it looks: what it is made of, and what comes out of its mouth. */
export const VOICES: Record<MonsterName, Voice> = {
  /** An old man who yelps, and in the end his sack bursts. */
  treasurer: {
    hurt: [flesh(0.4), slide('pulse', 430, 620, 0.12, 0.7), ...clang(2300, 0.12, 0.3)],
    death: [
      slide('pulse', 560, 170, 0.45, 0.7, { tremble: 13 }),
      ...after(
        0.3,
        thud(0.25),
        ...series('triangle', [2600, 3300, 2900, 3700, 3100, 4100], 0.07, 0.7),
      ),
    ],
  },
  // Meadows
  /** Gurgles with its lungs full of water. */
  drowner: {
    hurt: [splash(), slide('square', 190, 130, 0.17, 0.5, { tremble: 26 }), ...bubbles([310, 420])],
    death: [
      splash(0.25),
      slide('square', 210, 75, 0.5, 0.5, { tremble: 18 }),
      ...after(0.2, ...bubbles([420, 330, 380, 250, 200], 0.09)),
    ],
  },
  ghoul,
  'great-ghoul': resize(ghoul, GREAT),
  'lesser-ghoul': resize(ghoul, LESSER),
  /** Caws. */
  raven: {
    hurt: [
      slide('pulse', 780, 560, 0.13, 0.8, { tremble: 48 }),
      slide('noise', 7000, 4000, 0.1, 0.4),
    ],
    death: [
      slide('pulse', 860, 620, 0.13, 0.8, { tremble: 48 }),
      ...after(0.16, slide('pulse', 740, 300, 0.32, 0.8, { tremble: 40 })),
      // The wings flap for the last time.
      ...after(0.12, ...series('noise', [5000, 4200, 3400, 2600], 0.08, 0.6)),
    ],
  },
  /** Has no voice, only straw and a pole that breaks. */
  scarecrow: {
    hurt: [rustle(0.18, 0.9), ...knock([360])],
    death: [
      rustle(0.7, 0.9),
      ...knock([420, 310, 240], 0.09),
      ...after(
        0.3,
        slide('noise', 2600, 700, 0.12, 1, { decay: 0.03 }),
        ...knock([170, 130], 0.12),
      ),
    ],
  },
  /** Hisses through its fangs, and turns into bats and dust. */
  upir: {
    hurt: [
      slide('noise', 9000, 5000, 0.18, 0.6, { decay: 0.08 }),
      slide('square', 310, 220, 0.18, 0.7),
    ],
    death: [
      slide('square', 420, 110, 0.7, 0.7, { tremble: 9 }),
      slide('noise', 9000, 2500, 0.9, 0.5, { decay: 0.4 }),
      ...after(0.45, ...series('pulse', [1500, 1900, 1650, 2200, 1800, 2500], 0.08, 0.35, 1.2)),
    ],
  },

  // Deepwood
  wolf,
  'great-wolf': resize(wolf, GREAT),
  'lesser-wolf': resize(wolf, LESSER),
  /** Squeaks like a wet mushroom, and bursts into spores. */
  toadstool: {
    hurt: [slide('triangle', 620, 1150, 0.09, 1), slide('noise', 3000, 1500, 0.05, 0.5)],
    death: [
      slide('triangle', 700, 1500, 0.12, 1),
      ...after(
        0.12,
        slide('triangle', 300, 70, 0.14, 1.2),
        slide('noise', 5000, 9000, 0.5, 0.8, { decay: 0.16 }),
      ),
    ],
  },
  /** A stump: knocks and creaks, and falls like a tree. */
  leshy: {
    hurt: [...knock([330, 250]), slide('square', 95, 125, 0.18, 0.4, { tremble: 42 })],
    death: [
      slide('square', 85, 150, 0.4, 0.5, { tremble: 32 }),
      ...after(
        0.36,
        slide('noise', 3500, 900, 0.12, 1, { decay: 0.04 }),
        ...knock([380, 280, 200]),
      ),
      ...after(0.55, thud(0.3, 1.2), rustle(0.35)),
    ],
  },
  /** Bellows like a stag from under its leaves. */
  borovoy: {
    hurt: [...knock([520, 400], 0.05, 0.8), slide('square', 140, 185, 0.2, 0.7), rustle(0.15, 0.5)],
    death: [
      slide('square', 150, 260, 0.25, 0.8),
      ...after(0.23, slide('square', 260, 70, 0.7, 0.8, { tremble: 11 })),
      ...after(0.7, ...knock([520, 400, 300], 0.08), rustle(0.5, 0.8), thud(0.3)),
    ],
  },
  /** Growls, and howls one last time. */
  werewolf: {
    hurt: [flesh(), slide('square', 125, 82, 0.24, 1, { tremble: 36 })],
    death: [
      slide('square', 110, 80, 0.3, 0.8, { tremble: 34 }),
      ...after(
        0.25,
        slide('pulse', 210, 440, 0.3, 0.8),
        slide('pulse', 440, 420, 0.4, 0.8, { at: 0.28 }),
        slide('pulse', 420, 130, 0.5, 0.8, { at: 0.66 }),
      ),
      ...after(1.3, thud(0.35, 1.2)),
    ],
  },

  // Mire
  /** Clucks like a hen. */
  kikimora: {
    hurt: [slide('pulse', 620, 480, 0.05, 0.8), ...after(0.06, slide('pulse', 560, 900, 0.1, 0.8))],
    death: [
      ...series('pulse', [640, 600, 660], 0.08, 0.8, 0.75),
      ...after(0.25, slide('pulse', 640, 1100, 0.1, 0.8)),
      ...after(0.34, slide('pulse', 1100, 330, 0.3, 0.8, { tremble: 21 }), rustle(0.3, 0.5)),
    ],
  },
  /** A cold flame that rings like glass, and is blown out. */
  wisp: {
    hurt: [
      slide('triangle', 1250, 1480, 0.2, 1, { decay: 0.09 }),
      slide('triangle', 1870, 2200, 0.2, 0.5, { decay: 0.06 }),
    ],
    death: [
      slide('triangle', 1600, 420, 0.65, 1, { tremble: 13 }),
      slide('triangle', 2400, 630, 0.65, 0.5, { tremble: 13 }),
      slide('noise', 4000, 10_000, 0.4, 0.3, { decay: 0.2 }),
    ],
  },
  toad,
  'great-toad': resize(toad, GREAT),
  'lesser-toad': resize(toad, LESSER),
  /** Bubbles deep in its belly. */
  vodyanoy: {
    hurt: [splash(), slide('square', 105, 75, 0.22, 0.7, { tremble: 20 }), ...bubbles([190, 250])],
    death: [
      slide('square', 125, 48, 0.8, 0.8, { tremble: 14 }),
      ...bubbles([240, 190, 270, 160, 210, 130], 0.12),
      ...after(0.7, splash(0.5, 1), thud(0.3)),
    ],
  },
  /** Cackles even when it hurts. */
  'bog-hag': {
    hurt: series('pulse', [560, 470], 0.09, 0.8, 0.8),
    death: [
      ...series('pulse', [520, 580, 640, 720, 800], 0.1, 0.8, 0.8),
      ...after(0.5, slide('pulse', 900, 160, 0.7, 0.8, { tremble: 16 })),
      ...after(0.9, splash(0.4), ...bubbles([300, 240, 190], 0.1)),
    ],
  },

  // Cinderlands
  striga,
  /** Sighs like hot wind, and drops the sickle. */
  'noon-witch': {
    hurt: [
      slide('triangle', 760, 560, 0.2, 1, { tremble: 12 }),
      slide('noise', 7000, 3500, 0.18, 0.35),
    ],
    death: [
      slide('triangle', 700, 980, 0.18, 1),
      ...after(0.16, slide('triangle', 980, 260, 0.6, 1, { tremble: 9 })),
      slide('noise', 3000, 8000, 0.7, 0.35),
      ...after(0.6, ...clang(1500, 0.3, 0.6)),
    ],
  },
  'ember-skull': emberSkull,
  'great-ember-skull': resize(emberSkull, GREAT),
  'lesser-ember-skull': resize(emberSkull, LESSER),
  /** Roars and spits fire. */
  zmey: {
    hurt: [
      slide('square', 175, 110, 0.24, 0.9, { tremble: 28 }),
      slide('noise', 3500, 1200, 0.2, 0.7),
    ],
    death: [
      slide('square', 130, 240, 0.2, 0.9, { tremble: 28 }),
      ...after(0.18, slide('square', 240, 50, 0.9, 0.9, { tremble: 21 }), crackle(0.9, 1)),
      ...after(0.95, thud(0.35, 1.4)),
    ],
  },
  /** An anvil with a grunt. */
  'ash-smith': {
    hurt: [...clang(620, 0.22), slide('square', 120, 85, 0.18, 0.7, { tremble: 24 })],
    death: [
      slide('square', 140, 45, 0.9, 0.8, { tremble: 18 }),
      crackle(0.8),
      // The hammer falls, and bounces once.
      ...after(0.75, thud(0.3, 1.2), ...clang(520, 0.6, 0.8)),
      ...after(1, ...clang(560, 0.4, 0.4)),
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
    hurt: [...rattle([1050, 820, 930], 0.045), slide('square', 95, 75, 0.17, 0.6)],
    death: [
      slide('square', 125, 55, 0.6, 0.7, { tremble: 13 }),
      ...after(0.3, ...rattle([1200, 950, 1100, 800, 900, 650, 500], 0.065, 1)),
      ...after(0.75, ...clang(1250, 0.45, 0.5)),
      ...after(0.95, ...clang(1400, 0.35, 0.3)),
    ],
  },
  /** Bones that echo in an empty shrine. */
  'bone-priest': {
    volume: 1.2,
    hurt: [...rattle([700, 540]), ...knock([260], 0.12, 1)],
    death: [
      // A chant that falls apart.
      slide('triangle', 147, 139, 0.6, 1),
      slide('triangle', 220, 208, 0.6, 0.8),
      ...after(0.55, slide('triangle', 139, 44, 0.8, 1.2, { tremble: 10 })),
      ...after(0.6, ...rattle([900, 700, 820, 600, 680, 480, 400, 330], 0.085, 0.9)),
    ],
  },

  // The wells that overflow
  /** Gurgles in his bucket. At the end it falls down the well. */
  studnik: {
    hurt: [...clang(310, 0.14, 0.4), ...bubbles([190, 240], 0.06)],
    death: [
      ...bubbles([260, 220, 180, 140], 0.1),
      ...after(0.35, slide('triangle', 300, 45, 0.9, 1, { tremble: 10 })),
      ...after(1.1, ...clang(230, 0.4, 0.6), splash(0.5, 0.9)),
    ],
  },

  // Sunken Crypt
  /** Hollow armour full of water. */
  'drowned-knight': {
    hurt: [...clang(480, 0.18, 0.4), splash(0.1, 0.4), ...bubbles([240, 320])],
    death: [
      slide('square', 160, 60, 0.5, 0.6, { tremble: 19 }),
      ...bubbles([320, 260, 300, 200], 0.09),
      ...after(0.4, ...clang(420, 0.4, 0.6), thud(0.2, 0.8)),
      ...after(0.6, ...clang(510, 0.25, 0.3)),
    ],
  },
  /** Slurps, and is squashed. */
  leech: {
    hurt: [slide('noise', 1500, 4200, 0.12, 0.5), slide('triangle', 210, 390, 0.12, 1.1)],
    death: [
      slide('triangle', 380, 130, 0.25, 1.1, { tremble: 27 }),
      ...after(0.22, splash(0.3, 0.9), flesh(0.8), ...bubbles([230, 170, 200], 0.08)),
    ],
  },
  /** Even her pain sounds like a song. */
  rusalka: {
    hurt: [
      slide('triangle', 880, 780, 0.1, 1),
      ...after(0.09, slide('triangle', 1040, 830, 0.15, 1, { tremble: 12 })),
    ],
    death: [
      slide('triangle', 1040, 930, 0.18, 1),
      ...after(0.17, slide('triangle', 930, 780, 0.18, 1)),
      ...after(0.34, slide('triangle', 780, 290, 0.6, 1, { tremble: 10 })),
      ...after(0.6, splash(0.35, 0.6), ...bubbles([520, 430, 350], 0.09)),
    ],
  },
  /** A belch from the bottom of a river, and the tail that slaps the floor. */
  catfish: {
    hurt: [splash(0.14), slide('square', 80, 118, 0.22, 0.8, { tremble: 29 })],
    death: [
      slide('square', 135, 42, 0.8, 0.9, { tremble: 23 }),
      ...bubbles([170, 230, 140, 190], 0.13),
      ...after(0.55, thud(0.16, 1.1), splash(0.15, 0.8)),
      ...after(0.8, thud(0.16, 0.9), splash(0.15, 0.6)),
      ...after(1.1, thud(0.3, 1.2), splash(0.4, 0.9)),
    ],
  },

  // Striga's Nest
  /** Squeaks at the edge of hearing. */
  bat: {
    hurt: series('pulse', [2300, 2700], 0.06, 0.5, 0.8),
    death: [
      ...series('pulse', [2500, 2900, 2400], 0.07, 0.5, 0.8),
      ...after(0.2, slide('pulse', 2600, 700, 0.3, 0.5, { tremble: 31 })),
      ...after(0.25, ...series('noise', [4600, 3800, 3000], 0.07, 0.6)),
    ],
  },
  /** Hoots, and screeches when it falls. */
  strix: {
    hurt: [slide('triangle', 470, 390, 0.18, 1.2, { tremble: 21 }), rustle(0.12, 0.4)],
    death: [
      slide('triangle', 430, 400, 0.14, 1.2),
      ...after(0.17, slide('pulse', 1200, 420, 0.45, 0.6, { tremble: 26 })),
      ...after(0.3, ...series('noise', [4400, 3700, 3000, 2300], 0.09, 0.6)),
      ...after(0.65, thud(0.18, 0.7)),
    ],
  },
  /** Too weak to scream. Thanks for the end with a sigh. */
  thrall: {
    hurt: [flesh(0.6), slide('triangle', 260, 200, 0.2, 1.2, { tremble: 10 })],
    death: [
      flesh(),
      slide('triangle', 270, 310, 0.2, 1.1),
      ...after(0.18, slide('triangle', 310, 120, 0.6, 1.1, { tremble: 8 })),
      slide('noise', 2500, 900, 0.7, 0.3),
      ...after(0.7, thud(0.2, 0.9), ...rattle([800, 620], 0.07)),
    ],
  },
  'elder-striga': resize(striga, 1.25),

  // Bottom of the Well
  /** Giggles and bleats, a very small devil. */
  imp: {
    hurt: series('square', [620, 740], 0.07, 0.5, 0.8),
    death: [
      ...series('square', [700, 820, 640], 0.07, 0.5, 0.8),
      ...after(0.22, slide('square', 760, 170, 0.35, 0.6, { tremble: 24 })),
      ...after(0.45, crackle(0.3, 0.6)),
    ],
  },
  /** Barks, and its fire goes out. */
  hellhound: {
    hurt: [slide('square', 260, 150, 0.12, 0.9, { tremble: 40 }), crackle(0.14, 0.5)],
    death: [
      slide('square', 280, 170, 0.12, 0.9, { tremble: 40 }),
      ...after(0.13, slide('pulse', 620, 190, 0.45, 0.6, { decay: 0.3 })),
      ...after(0.3, crackle(0.5, 0.8), slide('noise', 9000, 2500, 0.5, 0.4, { decay: 0.2 })),
    ],
  },
  /** Coughs up dust under its chains, and drops the pickaxe. */
  'cursed-digger': {
    hurt: [
      slide('noise', 2400, 900, 0.09, 0.8, { decay: 0.04 }),
      slide('square', 170, 120, 0.16, 0.7),
      ...rattle([1500, 1750], 0.05, 0.4),
    ],
    death: [
      slide('square', 185, 65, 0.6, 0.7, { tremble: 14 }),
      ...after(0.25, ...rattle([1700, 1500, 1800, 1400], 0.07, 0.5)),
      ...after(0.55, ...clang(900, 0.35, 0.6), thud(0.25)),
    ],
  },
  /** A bies whose chains clank with every blow, and break in the end. */
  'chained-bies': {
    hurt: [
      slide('square', 185, 130, 0.22, 0.8, { tremble: 17 }),
      ...clang(760, 0.14, 0.35),
      flesh(0.4),
    ],
    death: [
      slide('square', 240, 185, 0.35, 0.8, { tremble: 13 }),
      ...clang(700, 0.3, 0.5),
      ...after(0.33, slide('square', 185, 46, 0.8, 0.9, { tremble: 21 })),
      ...after(0.5, ...rattle([1500, 1300, 1600, 1200, 1400, 1100], 0.08, 0.6)),
      ...after(1, ...clang(560, 0.4, 0.6), thud(0.35, 1.3)),
    ],
  },

  // Harvest Barn
  /** Rustles, and its seams tear. */
  'straw-doll': {
    hurt: [rustle(0.14, 0.8), slide('triangle', 540, 700, 0.09, 0.8)],
    death: [
      rustle(0.5, 0.9),
      ...series('noise', [3200, 2600, 2100], 0.08, 0.7),
      ...after(0.3, slide('triangle', 620, 260, 0.3, 0.8, { tremble: 14 })),
    ],
  },
  /** Squeals. */
  'barn-rat': {
    hurt: [flesh(0.4), slide('pulse', 1500, 1900, 0.09, 0.5)],
    death: [
      slide('pulse', 1600, 2100, 0.12, 0.5),
      ...after(0.12, slide('pulse', 2000, 700, 0.35, 0.5, { tremble: 29 })),
      ...after(0.42, thud(0.14, 0.6)),
    ],
  },
  /** Hollow, and splits open. */
  'rotten-pumpkin': {
    hurt: [...knock([210, 180], 0.05), flesh(0.4)],
    death: [
      ...knock([230, 190], 0.08, 1.3),
      ...after(0.18, splash(0.25, 0.9), flesh(0.9), thud(0.2)),
      ...after(0.3, crackle(0.35, 0.5)),
    ],
  },
  /** Wood on wood, and the flail falls last. */
  thresher: {
    hurt: [rustle(0.2, 0.8), ...knock([280, 340], 0.06)],
    death: [
      slide('square', 95, 130, 0.35, 0.5, { tremble: 36 }),
      rustle(0.8, 0.9),
      ...after(0.35, ...knock([360, 300, 240, 190], 0.1)),
      ...after(0.85, thud(0.3, 1.2), ...knock([150], 0.1)),
    ],
  },

  // Ghoul Warren
  /** Gulps through a very long throat. */
  'grave-worm': {
    hurt: [flesh(0.6), slide('triangle', 160, 270, 0.17, 1.1, { tremble: 23 })],
    death: [
      slide('triangle', 290, 90, 0.5, 1.1, { tremble: 20 }),
      ...after(0.4, flesh(0.9), splash(0.2, 0.6)),
      ...after(0.55, thud(0.25)),
    ],
  },
  gnawer: resize(ghoul, 0.78),
  /** Barks with no lungs, so only its bones are heard. */
  'bone-hound': {
    hurt: [...rattle([1500, 1200]), slide('pulse', 430, 300, 0.1, 0.5)],
    death: [
      slide('pulse', 460, 640, 0.09, 0.5),
      ...after(0.08, slide('pulse', 640, 240, 0.3, 0.5)),
      ...after(0.25, ...rattle([1600, 1300, 1450, 1000, 1150, 800], 0.06, 0.9)),
    ],
  },
  'corpse-eater': resize(ghoul, 1.3),

  // Spore Hollow
  /** Squeaks, higher than its parents. */
  sporeling: {
    hurt: [slide('triangle', 900, 1500, 0.08, 1), slide('noise', 3500, 1800, 0.05, 0.4)],
    death: [
      ...series('triangle', [950, 1200, 1500], 0.07, 1, 1.2),
      ...after(0.22, slide('noise', 5500, 9500, 0.35, 0.7, { decay: 0.12 })),
    ],
  },
  /** Lets out air. */
  puffball: {
    hurt: [slide('noise', 2200, 4800, 0.14, 0.6), slide('triangle', 260, 340, 0.12, 1)],
    death: [
      slide('triangle', 240, 520, 0.25, 1.1),
      ...after(0.24, thud(0.16, 1.2), slide('noise', 3500, 8500, 0.6, 0.9, { decay: 0.2 })),
    ],
  },
  /** Its shell clicks, and cracks. */
  'rot-beetle': {
    hurt: [...rattle([620, 760], 0.04, 1), slide('pulse', 210, 180, 0.12, 0.6, { tremble: 60 })],
    death: [
      slide('pulse', 230, 120, 0.4, 0.7, { tremble: 60 }),
      ...after(0.3, ...rattle([820, 640, 700, 500], 0.05, 1.1), flesh(0.8)),
    ],
  },
  /** Empty armour with something soft inside. */
  'mould-knight': {
    hurt: [...clang(540, 0.16, 0.4), slide('triangle', 480, 760, 0.1, 0.9)],
    death: [
      slide('triangle', 520, 1050, 0.25, 0.9),
      ...after(0.22, slide('noise', 4500, 8500, 0.5, 0.7, { decay: 0.2 })),
      ...after(0.4, ...clang(500, 0.4, 0.6)),
      ...after(0.7, ...clang(610, 0.3, 0.4), thud(0.25)),
    ],
  },

  // Rootwood
  /** Creaks, and snaps. */
  'root-crawler': {
    hurt: [slide('square', 120, 165, 0.16, 0.5, { tremble: 46 }), ...knock([420])],
    death: [
      slide('square', 110, 190, 0.35, 0.5, { tremble: 44 }),
      ...after(0.32, ...knock([460, 380, 300, 230], 0.06)),
      ...after(0.5, rustle(0.25, 0.6)),
    ],
  },
  /** A nut that chatters, until it is cracked. */
  'acorn-sprite': {
    hurt: [...knock([820, 960], 0.04, 1), slide('triangle', 1100, 1300, 0.08, 0.6)],
    death: [
      ...series('triangle', [1200, 1000, 1300], 0.07, 0.7),
      ...after(0.22, slide('noise', 4200, 1400, 0.06, 1, { decay: 0.02 })),
      ...after(0.26, ...knock([760, 600, 480], 0.07)),
    ],
  },
  /** The yelp of a wolf from a hollow trunk. */
  'bark-wolf': {
    hurt: [...knock([370], 0.05), slide('pulse', 400, 620, 0.12, 0.6)],
    death: [
      slide('pulse', 380, 690, 0.1, 0.6),
      ...after(0.09, slide('pulse', 690, 210, 0.45, 0.6, { decay: 0.3 })),
      ...after(0.35, ...knock([410, 330, 260], 0.08), rustle(0.3, 0.5)),
    ],
  },
  /** Roars in the rut, and its antlers break. */
  'thorn-stag': {
    hurt: [slide('square', 200, 150, 0.2, 0.7, { tremble: 31 }), ...knock([480], 0.05, 0.8)],
    death: [
      slide('square', 190, 330, 0.25, 0.8, { tremble: 25 }),
      ...after(0.23, slide('square', 330, 80, 0.7, 0.8, { tremble: 18 })),
      ...after(0.65, ...knock([560, 440, 510, 360], 0.07), thud(0.3, 1.2)),
    ],
  },

  // Kikimora’s Loom
  /** Ticks like a wheel, and curls up. */
  'spindle-spider': {
    hurt: series('pulse', [1700, 1500], 0.05, 0.5, 0.9),
    death: [
      ...series('pulse', [1800, 1650, 1500, 1350, 1200], 0.05, 0.5, 0.9),
      ...after(0.25, slide('pulse', 1100, 380, 0.25, 0.5, { tremble: 33 }), flesh(0.5)),
    ],
  },
  /** Mumbles through the thread. */
  cocoon: {
    hurt: [rustle(0.12, 0.5), slide('triangle', 230, 190, 0.18, 1.1, { tremble: 13 })],
    death: [
      slide('triangle', 210, 290, 0.3, 1.1, { tremble: 13 }),
      ...after(0.28, slide('noise', 7000, 2000, 0.25, 0.8, { decay: 0.08 })),
      ...after(0.4, slide('triangle', 280, 110, 0.45, 0.9, { tremble: 9 })),
    ],
  },
  /** Clucks faster than her mother. */
  spinner: {
    hurt: [
      slide('pulse', 820, 640, 0.05, 0.7),
      ...after(0.05, slide('pulse', 760, 1150, 0.09, 0.7)),
    ],
    death: [
      ...series('pulse', [860, 800, 900, 780], 0.06, 0.7, 0.8),
      ...after(0.26, slide('pulse', 1200, 420, 0.3, 0.7, { tremble: 25 })),
      ...after(0.5, ...knock([640, 520], 0.08, 0.8)),
    ],
  },
  /** Hisses, and her legs fold one after another. */
  'web-widow': {
    hurt: [
      slide('noise', 8000, 4500, 0.16, 0.5, { decay: 0.07 }),
      slide('pulse', 700, 560, 0.15, 0.6, { tremble: 38 }),
    ],
    death: [
      slide('pulse', 740, 1200, 0.2, 0.6, { tremble: 38 }),
      ...after(0.18, slide('pulse', 1200, 170, 0.7, 0.6, { tremble: 27 })),
      ...after(0.6, ...rattle([1300, 1200, 1100, 1000, 900, 800, 700, 600], 0.055, 0.7)),
      ...after(1, thud(0.25)),
    ],
  },

  // Lantern Fen
  /** Moans from far away. */
  'lost-soul': {
    hurt: [
      slide('triangle', 610, 480, 0.24, 1, { tremble: 7 }),
      slide('noise', 5000, 3000, 0.15, 0.25),
    ],
    death: [
      slide('triangle', 480, 720, 0.35, 1, { tremble: 7 }),
      ...after(0.33, slide('triangle', 720, 1300, 0.6, 0.8, { decay: 0.35, tremble: 9 })),
      slide('noise', 3000, 9000, 0.8, 0.25),
    ],
  },
  /** Coughs up water. */
  'bog-pilgrim': {
    hurt: [flesh(0.5), slide('square', 150, 110, 0.18, 0.6, { tremble: 18 }), splash(0.08, 0.4)],
    death: [
      slide('square', 165, 65, 0.55, 0.7, { tremble: 15 }),
      ...after(0.25, ...bubbles([300, 240, 280, 180], 0.1)),
      ...after(0.55, splash(0.3, 0.8), ...knock([330, 270], 0.1)),
    ],
  },
  /** Soft wings that beat on glass. */
  'fen-moth': {
    hurt: [
      ...series('noise', [5200, 4600], 0.05, 0.6),
      slide('triangle', 1350, 1150, 0.12, 0.6, { tremble: 42 }),
    ],
    death: [
      slide('triangle', 1400, 500, 0.4, 0.7, { tremble: 42 }),
      ...series('noise', [5600, 4900, 4200, 3500, 2800, 2200], 0.07, 0.6),
    ],
  },
  /** Never says a word. His boat creaks for him, and the lantern goes out. */
  ferryman: {
    hurt: [...knock([240, 190], 0.07), splash(0.12, 0.5), ...rattle([880], 0.05, 0.6)],
    death: [
      slide('square', 75, 110, 0.5, 0.5, { tremble: 28 }),
      ...after(0.4, ...rattle([1000, 820, 900, 660], 0.08, 0.9)),
      ...after(0.7, slide('triangle', 1500, 420, 0.4, 0.8, { tremble: 13 }), splash(0.6, 1)),
      ...after(0.9, ...bubbles([200, 160, 180, 120], 0.12)),
    ],
  },

  // Noonday Field
  /** Dry ears that whisper. */
  'wheat-wraith': {
    hurt: [rustle(0.2, 0.7), slide('triangle', 680, 540, 0.16, 0.7, { tremble: 15 })],
    death: [
      slide('triangle', 640, 900, 0.2, 0.8, { tremble: 15 }),
      ...after(0.18, slide('triangle', 900, 300, 0.45, 0.8, { tremble: 12 })),
      rustle(0.8, 0.8),
    ],
  },
  /** Chirps. */
  locust: {
    hurt: [slide('pulse', 3100, 2800, 0.12, 0.45, { tremble: 55 })],
    death: [
      slide('pulse', 3200, 1500, 0.35, 0.45, { tremble: 55 }),
      ...after(0.3, ...rattle([1900, 1500], 0.05, 0.6), flesh(0.4)),
    ],
  },
  /** Charcoal that crumbles. */
  'burnt-reaper': {
    hurt: [crackle(0.16, 0.7), slide('square', 135, 100, 0.18, 0.7, { tremble: 26 })],
    death: [
      slide('square', 150, 60, 0.5, 0.7, { tremble: 22 }),
      ...after(0.2, crackle(0.6, 0.9)),
      ...after(0.45, ...clang(1300, 0.3, 0.5), ...series('noise', [2400, 1900, 1400], 0.09, 0.7)),
    ],
  },
  /** The sigh of the noon witch when the wind turns cold. */
  'dusk-witch': {
    hurt: [
      slide('triangle', 590, 430, 0.22, 1, { tremble: 10 }),
      slide('noise', 5500, 2500, 0.18, 0.35),
    ],
    death: [
      slide('triangle', 540, 790, 0.22, 1),
      slide('triangle', 572, 837, 0.22, 0.6),
      ...after(0.2, slide('triangle', 790, 190, 0.8, 1, { tremble: 8 })),
      slide('noise', 2500, 6500, 0.9, 0.35),
      ...after(0.75, ...clang(1350, 0.35, 0.6)),
      ...after(0.95, ...clang(1600, 0.25, 0.4)),
    ],
  },

  // Dragon’s Hoard
  /** Tries to roar. */
  whelp: {
    hurt: [slide('square', 380, 260, 0.14, 0.7, { tremble: 33 }), crackle(0.08, 0.4)],
    death: [
      slide('square', 340, 560, 0.14, 0.7, { tremble: 33 }),
      ...after(0.13, slide('square', 560, 140, 0.45, 0.7, { tremble: 26 })),
      ...after(0.4, crackle(0.3, 0.7), thud(0.16, 0.7)),
    ],
  },
  /** Sizzles. */
  salamander: {
    hurt: [
      slide('noise', 9500, 6500, 0.16, 0.5, { decay: 0.08 }),
      slide('pulse', 330, 430, 0.12, 0.6),
    ],
    death: [
      slide('pulse', 400, 170, 0.35, 0.7, { tremble: 30 }),
      slide('noise', 10_500, 3000, 0.7, 0.7, { decay: 0.28 }),
      ...after(0.3, crackle(0.35, 0.6)),
    ],
  },
  /** Armour still too hot to touch. */
  'charred-knight': {
    hurt: [...clang(430, 0.18, 0.45), crackle(0.12, 0.5)],
    death: [
      slide('square', 140, 70, 0.45, 0.6, { tremble: 16 }),
      ...after(0.2, crackle(0.5, 0.7)),
      ...after(0.4, ...clang(390, 0.4, 0.6), thud(0.22)),
      ...after(0.65, ...clang(1150, 0.3, 0.4)),
    ],
  },
  /** Screams higher than its father, and its wings slap the ground. */
  wyvern: {
    hurt: [
      slide('square', 260, 180, 0.2, 0.8, { tremble: 30 }),
      slide('noise', 4000, 1800, 0.14, 0.5),
    ],
    death: [
      slide('square', 230, 460, 0.2, 0.8, { tremble: 30 }),
      ...after(0.18, slide('square', 460, 85, 0.75, 0.8, { tremble: 23 })),
      ...after(0.5, ...series('noise', [3000, 2500, 2000], 0.12, 0.8)),
      ...after(0.95, thud(0.3, 1.2), crackle(0.3, 0.6)),
    ],
  },

  // House of Nightmares
  /** Talks in its sleep. */
  sleepwalker: {
    hurt: [flesh(0.3), slide('triangle', 330, 290, 0.22, 1.1, { tremble: 6 })],
    death: [
      slide('triangle', 300, 340, 0.3, 1.1, { tremble: 6 }),
      // Wakes up at last.
      ...after(0.3, slide('noise', 1800, 4500, 0.2, 0.5), slide('triangle', 340, 620, 0.16, 1.1)),
      ...after(0.5, slide('triangle', 480, 170, 0.45, 0.9), thud(0.2, 0.8)),
    ],
  },
  /** Knuckles that crack. */
  'night-hand': {
    hurt: [...knock([700, 560], 0.045, 0.9), slide('square', 110, 80, 0.14, 0.6)],
    death: [
      ...knock([760, 680, 600, 520, 440], 0.07, 1),
      ...after(0.35, slide('square', 130, 45, 0.5, 0.8, { tremble: 12 })),
      ...after(0.6, slide('noise', 1500, 400, 0.35, 0.6)),
    ],
  },
  /** Blinks with every eye. */
  'dream-eater': {
    hurt: [flesh(0.6), ...bubbles([520, 640, 470], 0.045, 0.8)],
    death: [
      slide('triangle', 420, 140, 0.5, 1.1, { tremble: 19 }),
      ...after(0.15, ...bubbles([700, 560, 640, 480, 560, 400, 330], 0.07, 0.8)),
      ...after(0.6, flesh(0.9), splash(0.2, 0.6)),
    ],
  },
  /** Neighs through a skull. */
  'night-mare': {
    hurt: [slide('pulse', 900, 620, 0.2, 0.6, { tremble: 20 }), ...knock([300], 0.05, 0.8)],
    death: [
      slide('pulse', 700, 1300, 0.2, 0.7, { tremble: 20 }),
      ...after(0.18, slide('pulse', 1300, 330, 0.8, 0.7, { tremble: 15 })),
      ...after(0.55, ...knock([260, 230, 210, 180], 0.11, 1.2)),
      ...after(1, thud(0.35, 1.3)),
    ],
  },

  // Deathless Treasury
  /** Bones in a gold helmet. */
  'deathless-guard': {
    hurt: [...rattle([980, 1180], 0.045), ...clang(1050, 0.12, 0.3)],
    death: [
      ...rattle([1250, 1000, 1120, 860, 960, 700], 0.06, 0.9),
      ...after(0.3, ...clang(980, 0.35, 0.5)),
      ...after(0.5, ...clang(1120, 0.25, 0.3), thud(0.18, 0.7)),
    ],
  },
  /** Drums with its feet, and shrieks. */
  'grave-hare': {
    hurt: [...knock([190, 190], 0.05, 1.1), slide('pulse', 1250, 1450, 0.08, 0.4)],
    death: [
      slide('pulse', 1300, 1750, 0.14, 0.5),
      ...after(0.13, slide('pulse', 1750, 620, 0.3, 0.5, { tremble: 22 })),
      ...after(0.35, ...knock([200, 190, 180], 0.08, 1.1), ...rattle([1100, 900], 0.06, 0.6)),
    ],
  },
  /** Quacks like a rusty hinge. */
  'iron-duck': {
    hurt: [slide('pulse', 460, 350, 0.12, 0.7, { tremble: 52 }), ...clang(1500, 0.1, 0.25)],
    death: [
      slide('pulse', 480, 360, 0.12, 0.7, { tremble: 52 }),
      ...after(0.14, slide('pulse', 450, 180, 0.35, 0.7, { tremble: 44 })),
      ...after(0.4, ...clang(1350, 0.3, 0.5), ...rattle([2000, 1700, 1800, 1500], 0.06, 0.5)),
    ],
  },
  /** The lid slams, and all the coins fall out. */
  mimic: {
    hurt: [...knock([170, 220], 0.06, 1.3), ...rattle([2600, 3000], 0.05, 0.4)],
    death: [
      slide('square', 120, 65, 0.4, 0.8, { tremble: 24 }),
      ...after(0.35, thud(0.2, 1.4), ...knock([200, 150], 0.09, 1.3)),
      ...after(0.5, ...rattle([3000, 2600, 3200, 2800, 2500, 3100, 2700, 2300], 0.07, 0.5)),
    ],
  },

  // Bosses
  /** The deepest gurgle of all, and his anchor hits the floor. */
  'drowner-king': {
    hurt: [
      splash(0.16),
      slide('square', 88, 62, 0.26, 0.9, { tremble: 22 }),
      ...bubbles([150, 210], 0.08),
    ],
    death: [
      slide('square', 110, 72, 0.6, 0.9, { tremble: 17 }),
      ...after(0.55, slide('square', 98, 33, 1.1, 0.9, { tremble: 12 })),
      ...after(0.3, ...bubbles([210, 160, 240, 140, 190, 120, 160, 100], 0.15)),
      ...after(1.3, thud(0.5, 1.6), splash(0.8, 1.1), ...clang(310, 0.8, 0.7)),
    ],
  },
  /** The shriek of the strigas from a far bigger throat. */
  'striga-mother': {
    hurt: resize(striga, GREAT).hurt,
    death: [
      slide('pulse', 540, 1050, 0.3, 0.7),
      slide('pulse', 573, 1120, 0.3, 0.5),
      ...after(
        0.28,
        slide('pulse', 1050, 880, 0.5, 0.7, { tremble: 19 }),
        slide('pulse', 1120, 930, 0.5, 0.5, { tremble: 19 }),
      ),
      ...after(
        0.76,
        slide('pulse', 880, 95, 1, 0.7, { tremble: 13 }),
        slide('pulse', 930, 101, 1, 0.5),
      ),
      ...after(0.9, ...series('noise', [3600, 3200, 2800, 2400, 2000], 0.13, 0.7)),
      ...after(1.6, thud(0.4, 1.4)),
    ],
  },
  'lesser-striga': resize(striga, LESSER),
  /** A devil in a ring of stone, which falls apart. */
  'well-bies': {
    hurt: [
      ...knock([210, 160], 0.06, 1),
      slide('square', 92, 64, 0.26, 0.9, { tremble: 24 }),
      flesh(0.5),
    ],
    death: [
      slide('square', 100, 165, 0.35, 0.9, { tremble: 26 }),
      ...after(0.33, slide('square', 165, 30, 1.4, 1, { tremble: 15 })),
      ...after(0.6, ...knock([260, 200, 230, 160, 180, 130, 110], 0.14, 1.3)),
      ...after(0.6, slide('noise', 2200, 350, 1.4, 0.9, { decay: 0.7 })),
      ...after(1.6, thud(0.5, 1.8)),
    ],
  },
  /** A barn in a storm, and a laugh from the pumpkin. */
  'straw-king': {
    hurt: [rustle(0.2, 0.9), ...knock([150, 120], 0.07, 1.3)],
    death: [
      ...series('square', [190, 170, 200, 160], 0.13, 0.7, 0.85),
      rustle(1.4, 0.9),
      ...after(0.55, slide('square', 160, 40, 1, 0.8, { tremble: 10 })),
      ...after(0.8, ...knock([240, 200, 170, 140, 110], 0.13, 1.3)),
      ...after(1.5, thud(0.45, 1.6), ...clang(900, 0.5, 0.5)),
    ],
  },
  /** The deepest belch in the game. */
  'grave-glutton': {
    hurt: [flesh(0.8), slide('square', 72, 98, 0.26, 0.9, { tremble: 33 })],
    death: [
      slide('square', 85, 130, 0.5, 0.9, { tremble: 30 }),
      ...after(0.45, slide('square', 130, 32, 1.2, 1, { tremble: 24 })),
      ...after(0.7, splash(0.5, 1), ...bubbles([190, 150, 210, 130, 170], 0.13)),
      ...after(1.3, ...knock([170, 130], 0.14, 1.4), thud(0.5, 1.8)),
    ],
  },
  /** Sings from under her hat, and a cloud of spores is all that stays. */
  'amanita-queen': {
    hurt: [slide('triangle', 430, 620, 0.14, 1.1), slide('noise', 2500, 5000, 0.14, 0.5)],
    death: [
      slide('triangle', 420, 640, 0.35, 1.1, { tremble: 11 }),
      slide('triangle', 530, 800, 0.35, 0.8, { tremble: 11 }),
      ...after(0.33, slide('triangle', 640, 110, 1, 1.1, { tremble: 9 })),
      ...after(0.9, thud(0.35, 1.5), slide('noise', 3000, 9000, 1.2, 1, { decay: 0.45 })),
    ],
  },
  /** A great tree falls. */
  'elder-oak': {
    hurt: [...knock([140, 110], 0.08, 1.4), slide('square', 62, 84, 0.24, 0.7, { tremble: 38 })],
    death: [
      slide('square', 55, 105, 0.9, 0.8, { tremble: 34 }),
      ...after(
        0.8,
        slide('noise', 3200, 700, 0.2, 1.2, { decay: 0.07 }),
        ...knock([330, 260, 200, 150], 0.08, 1.3),
      ),
      ...after(1.1, rustle(1, 1), slide('square', 105, 30, 0.8, 0.8)),
      ...after(1.7, thud(0.5, 1.9)),
    ],
  },
  /** Cackles and clicks, until the thread snaps. */
  'great-weaver': {
    hurt: [
      ...series('pulse', [430, 350], 0.08, 0.7, 0.8),
      ...after(0.05, ...rattle([1400, 1200], 0.05, 0.5)),
    ],
    death: [
      ...series('pulse', [420, 470, 530, 600, 680], 0.09, 0.7, 0.8),
      ...after(0.45, slide('pulse', 800, 105, 1, 0.8, { tremble: 18 })),
      ...after(0.9, slide('noise', 9000, 3000, 0.08, 1, { decay: 0.03 })),
      ...after(1, ...rattle([1200, 1100, 1000, 900, 800, 700, 600, 500], 0.08, 0.9)),
      ...after(1.6, thud(0.4, 1.4)),
    ],
  },
  /** A bell under water, and then the flame goes out. */
  'lantern-keeper': {
    hurt: [...clang(260, 0.24, 0.5), slide('triangle', 180, 140, 0.24, 1, { tremble: 8 })],
    death: [
      ...clang(240, 0.9, 0.7),
      slide('triangle', 170, 240, 0.6, 1.1, { tremble: 8 }),
      ...after(0.55, slide('triangle', 240, 55, 1, 1.2, { tremble: 7 })),
      ...after(0.9, ...clang(200, 0.9, 0.6)),
      ...after(1.3, slide('noise', 8000, 1500, 0.8, 0.8, { decay: 0.3 }), splash(0.6, 0.9)),
    ],
  },
  /** The heat hums, breaks, and it is evening. */
  'lady-midday': {
    hurt: [
      slide('triangle', 940, 700, 0.22, 1, { tremble: 14 }),
      slide('triangle', 1175, 875, 0.22, 0.6, { tremble: 14 }),
    ],
    death: [
      slide('triangle', 780, 1180, 0.4, 1, { tremble: 14 }),
      slide('triangle', 975, 1475, 0.4, 0.7, { tremble: 14 }),
      ...after(0.38, slide('triangle', 1180, 150, 1.2, 1.1, { tremble: 9 })),
      slide('noise', 7000, 1200, 1.7, 0.4),
      ...after(1.2, ...clang(1250, 0.5, 0.6)),
      ...after(1.45, ...clang(1450, 0.4, 0.4), thud(0.3)),
    ],
  },
  /** Three throats that roar a little apart. */
  'zmey-gorynych': {
    hurt: [
      slide('square', 125, 85, 0.27, 0.8, { tremble: 26 }),
      ...after(0.03, slide('square', 158, 104, 0.22, 0.5, { tremble: 29 })),
      crackle(0.15, 0.6),
    ],
    death: [
      slide('square', 105, 190, 0.3, 0.8, { tremble: 26 }),
      ...after(0.12, slide('square', 135, 240, 0.3, 0.6, { tremble: 29 })),
      ...after(0.28, slide('square', 190, 34, 1.3, 0.9, { tremble: 19 })),
      ...after(0.42, slide('square', 240, 45, 1.1, 0.6, { tremble: 23 }), crackle(1.3, 1)),
      ...after(1.1, thud(0.3, 1.3)),
      ...after(1.35, thud(0.3, 1.4)),
      ...after(1.65, thud(0.5, 1.9)),
    ],
  },
  /** A lullaby on two notes that do not fit, and all the masks break. */
  'dream-mother': {
    hurt: [
      slide('triangle', 350, 250, 0.26, 1.1, { tremble: 13 }),
      slide('triangle', 371, 265, 0.26, 0.9, { tremble: 13 }),
    ],
    death: [
      slide('triangle', 294, 588, 0.6, 1.1, { tremble: 10 }),
      slide('triangle', 312, 624, 0.6, 0.9, { tremble: 10 }),
      ...after(0.55, slide('pulse', 1250, 140, 1.1, 0.6, { tremble: 16 })),
      ...after(0.9, ...rattle([2200, 1800, 2000, 1500, 1700, 1200, 1400, 900], 0.09, 0.9)),
      ...after(1.5, slide('triangle', 300, 60, 0.7, 1.2, { tremble: 7 })),
    ],
  },
  /** An eggshell, a needle that breaks, and then nothing is left of him. */
  'deathless-king': {
    hurt: [...rattle([640, 780, 560], 0.05, 1), slide('square', 78, 58, 0.24, 0.8)],
    death: [
      slide('square', 95, 150, 0.4, 0.8, { tremble: 17 }),
      ...after(
        0.4,
        slide('noise', 9500, 4000, 0.08, 1.2, { decay: 0.03 }),
        ...clang(2100, 0.4, 0.6),
      ),
      ...after(0.5, slide('square', 150, 28, 1.3, 0.9, { tremble: 11 })),
      ...after(0.8, ...rattle([900, 720, 820, 600, 700, 480, 560, 380, 300], 0.1, 1.1)),
      ...after(1.7, ...clang(1100, 0.5, 0.5), thud(0.4, 1.5)),
    ],
  },
  /** A clear call like a bell, over a fire. She goes out like one. */
  firebird: {
    hurt: [
      slide('pulse', 1180, 1560, 0.09, 0.6),
      ...after(0.08, slide('pulse', 1560, 1240, 0.14, 0.6, { tremble: 22 })),
      crackle(0.2, 0.6),
    ],
    death: [
      ...series('pulse', [1320, 1180, 990], 0.16, 0.6, 1.2),
      ...after(0.46, slide('pulse', 1480, 220, 1.1, 0.7, { tremble: 14 }), crackle(1.4, 1)),
      ...after(1.5, slide('noise', 9000, 900, 0.8, 0.8, { decay: 0.4 })),
      ...after(1.7, ...series('triangle', [1760, 2090, 2640], 0.12, 0.5)),
    ],
  },
  /** Two voices far below any other, and ribs that fall apart. */
  chernobog: {
    hurt: [
      ...rattle([700, 520], 0.05, 0.7),
      slide('square', 78, 52, 0.28, 0.9, { tremble: 17 }),
      slide('square', 83, 55, 0.28, 0.6, { tremble: 17 }),
    ],
    death: [
      slide('square', 70, 130, 0.6, 0.9, { tremble: 12 }),
      slide('square', 74, 138, 0.6, 0.6, { tremble: 12 }),
      ...after(
        0.58,
        slide('square', 130, 28, 1.6, 1, { tremble: 9 }),
        slide('triangle', 390, 60, 1.6, 0.8, { tremble: 11 }),
      ),
      ...after(1.1, ...rattle([1100, 900, 980, 760, 640, 700, 480], 0.11, 1)),
      ...after(1.95, thud(0.5, 1.8)),
    ],
  },
};
