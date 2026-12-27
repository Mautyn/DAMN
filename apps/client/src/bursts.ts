import type { Burst } from './burst.js';

/**
 * What flies in a fight, see docs/GDD.md. Whoever throws a burst may replace its colours, so the
 * ones here are only for what always looks the same. A test keeps all of them calm and muted.
 */

const STONE = '#4b4859';
const DARK_STONE = '#2f2b3a';
const BLUE = '#264763';
const LIGHT_BLUE = '#40748c';
const WATER = '#78b6ba';
const BONE = '#e0dac8';
const ORANGE = '#d0772b';
const GOLD = '#e0ae3e';

export const BURSTS = {
  /** Chips of a monster that the player has just hurt, away from the player. In its colours. */
  hit: {
    colours: [BONE],
    count: 5,
    size: 3,
    seconds: [0.2, 0.35],
    reach: [0.5, 1.3],
    spread: 1.8,
    jump: [0.2, 0.5],
    layer: 'air',
  },
  /** What breaks off a projectile, back where it came from. In its colour. */
  splinters: {
    colours: [STONE],
    count: 4,
    size: 2,
    seconds: [0.15, 0.25],
    reach: [0.4, 0.9],
    spread: 2.2,
    jump: [0.1, 0.4],
    layer: 'ground',
  },
  /** One block behind a projectile. In its colour. */
  trail: {
    colours: [STONE],
    count: 1,
    size: 3,
    seconds: [0.2, 0.3],
    reach: [0, 0.15],
    rise: [0, 0],
    layer: 'ground',
  },
  /** In front of the hands of the player who shoots. In the colour of the projectile. */
  launch: {
    colours: [STONE],
    count: 3,
    size: 2,
    seconds: [0.1, 0.2],
    reach: [0.3, 0.8],
    spread: 1.2,
    rise: [0, 0],
    layer: 'ground',
  },
  /** A monster dies. In its colours, together with the blocks of its picture. */
  death: {
    colours: [BONE],
    count: 9,
    size: 4,
    seconds: [0.3, 0.5],
    reach: [0.7, 1.7],
    jump: [0.4, 1],
    layer: 'air',
  },
  /** The dust that a dying monster raises. */
  dust: {
    colours: [STONE, DARK_STONE],
    count: 10,
    size: 4,
    seconds: [0.25, 0.45],
    reach: [0.6, 0.9],
    radius: 0.3,
    ring: true,
    rise: [0, 0.1],
    layer: 'ground',
  },
  /** One blow kills three monsters. On the ground, in the middle between them. */
  triple: {
    colours: [GOLD, ORANGE, BONE],
    fade: ORANGE,
    count: 32,
    size: 4,
    seconds: [0.4, 0.7],
    reach: [1.6, 2.6],
    radius: 0.4,
    ring: true,
    jump: [0.4, 1.2],
    layer: 'ground',
  },
  /** What is left of a monster flies to the player who gets the XP for it. */
  xp: {
    colours: [BONE, WATER],
    count: 4,
    size: 3,
    seconds: [0.5, 0.8],
    reach: [0.6, 1.2],
    rise: [0.2, 0.6],
    layer: 'ground',
  },
  /** A bag with something rare lands. No white in it, or the gold would look like a threat. */
  rare: {
    colours: [LIGHT_BLUE, WATER],
    fade: BLUE,
    count: 12,
    size: 3,
    seconds: [0.4, 0.7],
    reach: [0.4, 1.1],
    jump: [0.8, 1.6],
    layer: 'ground',
  },
  collector: {
    colours: [GOLD, ORANGE],
    fade: ORANGE,
    count: 26,
    size: 4,
    seconds: [0.5, 1],
    reach: [0.5, 1.8],
    jump: [1.2, 2.6],
    layer: 'ground',
  },
  /** What rises from such a bag for as long as it lies there. */
  rareGlimmer: {
    colours: [LIGHT_BLUE, WATER],
    fade: BLUE,
    count: 1,
    size: 2,
    seconds: [0.6, 0.9],
    reach: [0, 0],
    radius: 0.35,
    height: 0.3,
    rise: [0.5, 0.9],
    layer: 'ground',
  },
  collectorGlimmer: {
    colours: [GOLD],
    fade: ORANGE,
    count: 1,
    size: 3,
    seconds: [0.7, 1.1],
    reach: [0, 0],
    radius: 0.35,
    height: 0.3,
    rise: [1, 2],
    layer: 'ground',
  },
  /** The player gains a level. */
  levelUp: {
    colours: [GOLD, GOLD, BONE],
    fade: ORANGE,
    count: 24,
    size: 3,
    seconds: [0.5, 0.9],
    reach: [0.8, 2],
    jump: [1, 2.2],
    layer: 'ground',
  },
} satisfies Record<string, Burst>;
