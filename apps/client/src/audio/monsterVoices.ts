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
