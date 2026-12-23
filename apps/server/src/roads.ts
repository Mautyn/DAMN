import { Tile, type TileMap, type Vector } from '@damn/shared';
import { isIn, type Lair } from './lairs.js';
import { createNoise, createRandom } from './random.js';

/**
 * Old paved roads of the Outlands, on which players walk faster. Four of them leave the starting
 * point and each forks on the way, so that eight reach the farthest zone. See docs/GDD.md.
 */

const ROADS = 4;
/** Where a road starts to fork and where both arms have their final direction, in tiles. */
const FORK = { from: 190, to: 340 };
/** How far from the direction of the road its arms end up. They divide the circle evenly. */
const FORK_ANGLE = Math.PI / 8;
/** How far from the starting point the roads end, in tiles. */
const LENGTH = 480;
/** Half of the width, which changes on the way, in tiles. */
const HALF_WIDTH = { min: 1.6, max: 4.6 };
/** This close to its middle a road has no holes, so that players can stay on it. */
const CORE = 1.6;
/** How far the ragged edge strays from the width, in tiles. */
const RAGGEDNESS = 1.3;
/** The part of a road outside its core that is overgrown, roughly. */
const OVERGROWN = 0.15;
/** The bends: over how many tiles each kind changes, and how far to the side it leads at most. */
const BENDS = [
  { scale: 80, width: 34 },
  { scale: 32, width: 11 },
  { scale: 12, width: 2.5 },
];
/** The bends grow to their full width over this many tiles, so that all roads start in one place. */
const STRAIGHT = 60;
/** How far a whole road may be turned away from its even direction, in radians. */
const SCATTER = 0.12;
/** Tiles between a road and a lair, so that nobody runs into the guards. */
const LAIR_DISTANCE = 8;
/** How many shapes of a road to try. A lair in the way of the last one is built over it. */
const ATTEMPTS = 200;
/** Tiles between the points of a road. Much less than its width, so that there are no gaps. */
const STEP = 0.5;

/** A point in the middle of a road, and how wide the road is there. */
export interface RoadPoint extends Vector {
  halfWidth: number;
}

/** The points of each road from the starting point outwards, with the two arms as separate lines. */
export function planRoads(
  centre: number,
  seed: number,
  lairs: readonly Lair[] = [],
): RoadPoint[][] {
  const random = createRandom(seed);
  return Array.from({ length: ROADS }, (_, i) => {
    let arms: RoadPoint[][] = [];
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      arms = planRoad(centre, ((i + 0.5) / ROADS) * 2 * Math.PI, random);
      const isFree = arms.every((arm) =>
        arm.every((at) => !lairs.some((lair) => isIn(lair, at, HALF_WIDTH.max + LAIR_DISTANCE))),
      );
      if (isFree) break;
    }
    return arms;
  }).flat();
}

/** One road with random bends. Both arms share the part before the fork and then go their own way. */
function planRoad(centre: number, direction: number, random: () => number): RoadPoint[][] {
  const turned = direction + (random() * 2 - 1) * SCATTER;
  /** Changes along a line from -1 to 1. Line 0 is the shared part, 1 and 2 are the arms. */
  const createLines = (scale: number) => {
    const noise = createNoise(random, LENGTH, scale);
    return (line: number, distance: number) => noise(distance, line * scale) * 2 - 1;
  };
  const bends = BENDS.map(({ scale, width }) => ({ width, at: createLines(scale) }));
  const widths = createLines(14);
  return [1, 2].map((arm) =>
    Array.from({ length: LENGTH / STEP + 1 }, (_, i) => {
      const distance = i * STEP;
      const forked = ease((distance - FORK.from) / (FORK.to - FORK.from));
      const angle = turned + (arm === 1 ? -1 : 1) * FORK_ANGLE * forked;
      const mixed = (at: (line: number, distance: number) => number) =>
        at(0, distance) * (1 - forked) + at(arm, distance) * forked;
      const aside =
        ease(distance / STRAIGHT) *
        bends.reduce((sum, { width, at }) => sum + width * mixed(at), 0);
      const { min, max } = HALF_WIDTH;
      return {
        x: centre + Math.cos(angle) * distance - Math.sin(angle) * aside,
        y: centre + Math.sin(angle) * distance + Math.cos(angle) * aside,
        halfWidth: min + ((mixed(widths) + 1) / 2) * (max - min),
      };
    }),
  );
}

/** From 0 to 1 without a jerk at either end. */
function ease(part: number) {
  const t = Math.min(1, Math.max(0, part));
  return t * t * (3 - 2 * t);
}

/**
 * Paves the roads, through whatever stands in the way. Their edges are ragged, and in places the
 * ground given by `groundAt` has overgrown them.
 */
export function pave(
  map: TileMap,
  roads: readonly RoadPoint[][],
  seed: number,
  groundAt: (x: number, y: number) => Tile,
) {
  const random = createRandom(seed);
  const edge = createNoise(random, map.width, 2.5);
  const growth = createNoise(random, map.width, 3);
  const cover = (reach: (at: RoadPoint, x: number, y: number) => number, isCore: boolean) => {
    const far = Math.ceil(HALF_WIDTH.max + RAGGEDNESS);
    for (const at of roads.flat())
      for (let y = Math.floor(at.y) - far; y <= at.y + far; y++)
        for (let x = Math.floor(at.x) - far; x <= at.x + far; x++) {
          const away = (x + 0.5 - at.x) ** 2 + (y + 0.5 - at.y) ** 2;
          if (away > reach(at, x, y) ** 2) continue;
          const isBare = isCore || growth(x, y) < 1 - OVERGROWN * 1.7;
          map.fill(isBare ? Tile.road : groundAt(x, y), x, y);
        }
  };
  cover(({ halfWidth }, x, y) => Math.max(0, halfWidth + (edge(x, y) * 2 - 1) * RAGGEDNESS), false);
  // Last, so that no other point of a road leaves a hole in it.
  cover(() => CORE, true);
}
