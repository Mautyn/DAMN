import type { ClassId, SpecialId } from '@damn/shared';
import type { AnimationName } from './atlas.js';

/** What class items look like, see docs/GDD.md. A test keeps the pictures few and small. */

export type Colour = readonly [number, number, number];

/** Pictures that move together. */
export type Layer = {
  name: AnimationName;
  /** How many at once. */
  count: number;
  /** They are gone this long after the use, in seconds. Otherwise they stay with the effect. */
  seconds?: number;
} & (
  | {
      /**
       * `rise`: appear around the middle, rise and disappear, over and over. `fly`: fly outwards
       * once, up to `reach`. `puff`: stay in place and play their frames once. `ground`: stand
       * scattered in the area and play their frames over and over. `open`: a single one in the
       * middle that plays its frames once and keeps the last.
       */
      motion: 'rise' | 'fly' | 'puff' | 'ground' | 'open';
      /** In tiles. */
      reach?: number;
    }
  /** Circle around the middle at this distance. `turns` per second. */
  | { motion: 'orbit'; reach: number; turns: number }
  /** Fall from the sky all over the area, `count` per second, and stay for a moment. */
  | { motion: 'rain'; stuck: AnimationName }
);

export interface EffectLook {
  layers: readonly Layer[];
  /** The edge of the area that the item of the class reaches, if it shows any. */
  edge?: Colour;
  /** Covers the ground, so it has to be as dark as the ground. */
  fill?: Colour;
  /** Seconds until the area disappears. Without it the area stays as long as the effect. */
  areaSeconds?: number;
  /** A blast grows from the middle to the edge of the area at the start. */
  blast?: Colour;
  /** Grows from the user to the reach of the special at the start. */
  ring?: Colour;
}

/** Colours of the palette, without those that are too bright for the ground. */
const STEEL: Colour = [0x77, 0x75, 0x8a];
const WOOD: Colour = [0x9c, 0x6e, 0x44];
const GREEN: Colour = [0x52, 0x6a, 0x3c];
const DARK_GREEN: Colour = [0x13, 0x20, 0x1d];
const RED: Colour = [0x88, 0x1f, 0x2a];
const DARK_RED: Colour = [0x42, 0x0f, 0x1a];
const FIRE: Colour = [0xb8, 0x45, 0x2e];
const PURPLE: Colour = [0x5b, 0x34, 0x79];
const LILAC: Colour = [0x98, 0x63, 0xb3];
const DARK_PURPLE: Colour = [0x31, 0x1b, 0x48];
const WATER: Colour = [0x40, 0x74, 0x8c];
const NAVY: Colour = [0x15, 0x20, 0x3a];
const GOLD: Colour = [0xa2, 0x70, 0x50];

const CLASS_LOOKS: Record<ClassId, EffectLook> = {
  warrior: { layers: [{ motion: 'rise', name: 'effects/note/rise', count: 3 }] },
  welldigger: {
    layers: [{ motion: 'rise', name: 'effects/glint/rise', count: 3 }],
    edge: WOOD,
    areaSeconds: 0.5,
  },
  archer: {
    layers: [
      {
        motion: 'rain',
        name: 'effects/arrow-rain/fall',
        stuck: 'effects/arrow-rain/stuck',
        count: 9,
      },
    ],
    edge: STEEL,
  },
  shade: { layers: [{ motion: 'puff', name: 'effects/smoke/puff', count: 4 }] },
  mage: {
    layers: [{ motion: 'ground', name: 'effects/flame/burn', count: 5 }],
    edge: RED,
    fill: DARK_RED,
    blast: FIRE,
  },
  herbalist: { layers: [{ motion: 'rise', name: 'effects/herb/rise', count: 3 }], edge: GREEN },
};

/** The part of a set looks like the item of the class, but made of something else. */
const setLook = (
  picture: 'tide' | 'claw' | 'curse-flame',
  colours: Pick<EffectLook, 'edge' | 'fill' | 'ring'>,
  more: readonly Layer[] = [],
) => {
  const { edge, fill, ring } = colours;
  const rising: Layer = { motion: 'rise', name: `effects/${picture}/rise`, count: 4 };
  const around: EffectLook = { layers: [rising, ...more], ring };
  return {
    warrior: around,
    welldigger: { ...around, edge, areaSeconds: 0.5 },
    herbalist: { ...around, edge },
    shade: {
      layers: [{ motion: 'fly', name: `effects/${picture}/rise`, count: 6, reach: 1.4 }, ...more],
      ring,
    },
    archer: {
      layers: [
        {
          motion: 'rain',
          name: `effects/${picture}/fall`,
          stuck: `effects/${picture}/stuck`,
          count: 8,
        },
      ],
      edge,
      ring,
    },
    mage: {
      layers: [{ motion: 'ground', name: `effects/${picture}/burn`, count: 5 }],
      edge,
      fill,
      blast: edge,
      ring,
    },
  } satisfies Record<ClassId, EffectLook>;
};

/** Single looks belong to the item of one class, and those by class to a set. */
const SPECIAL_LOOKS: Record<SpecialId, EffectLook | Record<ClassId, EffectLook>> = {
  hounds: {
    layers: [{ motion: 'orbit', name: 'effects/hound/run', count: 2, reach: 1.6, turns: 0.7 }],
    ring: STEEL,
  },
  stampede: {
    layers: [
      { motion: 'fly', name: 'effects/hoof/fly', count: 8, reach: 3 },
      { motion: 'rise', name: 'effects/note/rise', count: 3 },
    ],
    ring: WOOD,
  },
  thunder: { layers: [{ motion: 'rise', name: 'effects/zap/rise', count: 5 }], ring: GOLD },
  souls: {
    layers: [{ motion: 'rise', name: 'effects/soul/rise', count: 4 }],
    edge: GREEN,
    areaSeconds: 0.5,
    ring: GREEN,
  },
  wisps: {
    layers: [
      { motion: 'orbit', name: 'effects/wisp-light/drift', count: 4, reach: 1, turns: -0.5 },
    ],
    edge: WATER,
    areaSeconds: 0.5,
  },
  dragonfire: {
    layers: [
      { motion: 'orbit', name: 'effects/dragonfire/burn', count: 10, reach: 2.6, turns: 0.12 },
    ],
    edge: FIRE,
    areaSeconds: 0.5,
    ring: FIRE,
  },
  ravens: {
    layers: [
      {
        motion: 'rain',
        name: 'effects/raven-rain/fall',
        stuck: 'effects/raven-rain/stuck',
        count: 6,
      },
    ],
    edge: PURPLE,
    fill: DARK_PURPLE,
  },
  jaws: {
    layers: [
      {
        motion: 'rain',
        name: 'effects/antler-rain/fall',
        stuck: 'effects/antler-rain/stuck',
        count: 8,
      },
    ],
    edge: WOOD,
  },
  stars: {
    layers: [
      {
        motion: 'rain',
        name: 'effects/star-rain/fall',
        stuck: 'effects/star-rain/stuck',
        count: 4.5,
      },
    ],
    edge: GOLD,
    fill: NAVY,
  },
  mist: {
    layers: [{ motion: 'puff', name: 'effects/mist/drift', count: 5, reach: 0.9, seconds: 1.2 }],
  },
  likho: {
    layers: [{ motion: 'open', name: 'effects/evil-eye/open', count: 1, seconds: 1 }],
    ring: LILAC,
  },
  flock: {
    layers: [{ motion: 'fly', name: 'effects/raven-flock/fly', count: 6, reach: 3 }],
    ring: STEEL,
  },
  hands: {
    layers: [{ motion: 'ground', name: 'effects/dead-hand/reach', count: 4 }],
    edge: PURPLE,
    fill: DARK_PURPLE,
    blast: LILAC,
  },
  gaze: {
    layers: [{ motion: 'open', name: 'effects/jar-eye/open', count: 1 }],
    edge: GREEN,
    fill: DARK_GREEN,
    blast: GREEN,
  },
  skulls: {
    layers: [{ motion: 'ground', name: 'effects/skull-fire/burn', count: 4 }],
    edge: GREEN,
    fill: DARK_GREEN,
    blast: GREEN,
  },
  poison: {
    layers: [{ motion: 'rise', name: 'effects/poison/rise', count: 6, reach: 1.8 }],
    edge: PURPLE,
    ring: PURPLE,
  },
  dance: {
    layers: [{ motion: 'orbit', name: 'effects/blossom/dance', count: 7, reach: 1.3, turns: 0.4 }],
    edge: GREEN,
    ring: LILAC,
  },
  spring: {
    layers: [
      { motion: 'fly', name: 'effects/spring/fly', count: 8, reach: 2.5 },
      { motion: 'rise', name: 'effects/spring/fly', count: 4 },
    ],
    edge: WATER,
    ring: WATER,
  },
  tide: setLook('tide', { edge: WATER, fill: NAVY, ring: WATER }, [
    { motion: 'orbit', name: 'effects/tide/rise', count: 5, reach: 1.7, turns: 0.5 },
  ]),
  talons: setLook('claw', { edge: STEEL, fill: DARK_PURPLE, ring: STEEL }),
  curse: setLook('curse-flame', { edge: PURPLE, fill: DARK_PURPLE, ring: LILAC }),
};

/** What an effect looks like. A special changes the look of the item of its class. */
export function lookOf(classId: ClassId, special: SpecialId | null): EffectLook {
  if (!special) return CLASS_LOOKS[classId];
  const look = SPECIAL_LOOKS[special];
  return 'layers' in look ? look : look[classId];
}

/** What is shown on every monster that a special does something to, if anything. */
export const STRIKES: Partial<Record<SpecialId, AnimationName>> = {
  hounds: 'effects/bite/snap',
  stampede: 'effects/horns/hit',
  thunder: 'effects/lightning/strike',
  souls: 'effects/soul/rise',
  dragonfire: 'effects/dragonfire/burn',
  ravens: 'effects/peck/hit',
  jaws: 'effects/jaws/snap',
  stars: 'effects/star-burst/burst',
  likho: 'effects/stare/stare',
  flock: 'effects/peck/hit',
  gaze: 'effects/stare/stare',
  skulls: 'effects/skull-fire/burn',
  poison: 'effects/poison/hit',
  talons: 'effects/claw-marks/slash',
  curse: 'effects/curse-mark/hit',
};
