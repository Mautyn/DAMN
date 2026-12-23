import { Tile, type TileMap, type Vector } from '@damn/shared';
import { isIn, type Lair } from './lairs.js';
import { createRandom } from './random.js';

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
/** Half of the width, in tiles. Five tiles are enough to stay on the road at the higher speed. */
const HALF_WIDTH = 2;
/** The bends: how long each is, in tiles, and how far to the side it leads. */
const BENDS = [
  { length: 170, width: 11 },
  { length: 67, width: 3.5 },
];
/** The bends grow to their full width over this many tiles, so that all roads start in one place. */
const STRAIGHT = 60;
/** How far a whole road may be turned away from its even direction, in radians. */
const SCATTER = 0.12;
/** Tiles between a road and a lair, so that nobody runs into the guards. */
const LAIR_DISTANCE = 8;
/** How many shapes of a road to try. A lair in the way of the last one is built over it. */
const ATTEMPTS = 200;
/** Tiles between the points of a road. Less than its width, so that there are no gaps. */
const STEP = 0.5;

/** The middle of each road from the starting point outwards, with the two arms as separate lines. */
export function planRoads(centre: number, seed: number, lairs: readonly Lair[] = []): Vector[][] {
  const random = createRandom(seed);
  return Array.from({ length: ROADS }, (_, i) => {
    let arms: Vector[][] = [];
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      arms = planRoad(centre, ((i + 0.5) / ROADS) * 2 * Math.PI, random);
      const isFree = arms.every((arm) =>
        arm.every((at) => !lairs.some((lair) => isIn(lair, at, HALF_WIDTH + LAIR_DISTANCE))),
      );
      if (isFree) break;
    }
    return arms;
  }).flat();
}

/** One road with random bends. Both arms share the part before the fork. */
function planRoad(centre: number, direction: number, random: () => number): Vector[][] {
  const turned = direction + (random() * 2 - 1) * SCATTER;
  const bends = BENDS.map((bend) => ({ ...bend, start: random() * 2 * Math.PI }));
  return [-1, 1].map((side) =>
    Array.from({ length: LENGTH / STEP + 1 }, (_, i) => {
      const distance = i * STEP;
      const forked = ease((distance - FORK.from) / (FORK.to - FORK.from));
      const angle = turned + side * FORK_ANGLE * forked;
      const aside =
        ease(distance / STRAIGHT) *
        bends.reduce(
          (sum, { length, width, start }) =>
            sum + width * Math.sin(start + (distance / length) * 2 * Math.PI),
          0,
        );
      return {
        x: centre + Math.cos(angle) * distance - Math.sin(angle) * aside,
        y: centre + Math.sin(angle) * distance + Math.cos(angle) * aside,
      };
    }),
  );
}

/** From 0 to 1 without a jerk at either end. */
function ease(part: number) {
  const t = Math.min(1, Math.max(0, part));
  return t * t * (3 - 2 * t);
}

/** Paves the roads, through whatever stands in the way. */
export function pave(map: TileMap, roads: readonly Vector[][]) {
  for (const road of roads)
    for (const { x, y } of road)
      map.fill(
        Tile.road,
        Math.floor(x) - HALF_WIDTH,
        Math.floor(y) - HALF_WIDTH,
        2 * HALF_WIDTH + 1,
        2 * HALF_WIDTH + 1,
      );
}
