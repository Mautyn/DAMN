import type { Vector } from '@damn/shared';
import { hash } from './startScene.js';

/** A block that flies off and lands on the ground. Distances are in tiles. */
export interface Piece {
  /** The point on the ground below it, at first. */
  x: number;
  y: number;
  /** How high above that point it starts. */
  height: number;
  /** How far it flies on each axis before it lands. */
  flight: Vector;
}

/** Seconds until all pieces lie on the ground. */
const FALL = 0.3;
/** How high they jump on the way, in tiles. */
const JUMP = 0.35;

/** A dying monster breaks into this many blocks on each axis, whatever its size. */
export const CUTS = 4;
/** Seconds until the blocks of a monster are gone. */
export const REMAINS_SECONDS = 0.6;
const SPLINTERS = 4;
export const SPLINTER_SECONDS = 0.2;

/** Where a piece is this long after it broke off, with its height already taken from `y`. */
export function placeOf({ x, y, height, flight }: Piece, age: number): Vector {
  const part = Math.min(1, age / FALL);
  const lift = height * (1 - part ** 2) + 4 * JUMP * part * (1 - part);
  return { x: x + flight.x * part, y: y + flight.y * part - lift };
}

/** The blocks of a picture this big whose feet are at `at`, row by row from the top left. */
export function remainsOf(at: Vector, width: number, height: number): Piece[] {
  return Array.from({ length: CUTS ** 2 }, (_, i) => {
    const column = (i % CUTS) + 0.5 - CUTS / 2;
    const row = Math.floor(i / CUTS);
    const angle = (hash(i, 1) % 1000) / 1000;
    return {
      x: at.x + (column / CUTS) * width,
      y: at.y,
      height: (1 - (row + 0.5) / CUTS) * height,
      // Mostly to the sides, so that the picture falls apart instead of just sinking.
      flight: { x: (column / CUTS) * width * 1.2, y: (angle - 0.5) * height * 0.8 },
    };
  });
}

/** What breaks off a projectile that hits something while flying in this direction. */
export function splintersOf(at: Vector, heading: number): Piece[] {
  return Array.from({ length: SPLINTERS }, (_, i) => {
    // Back where it came from, in a fan.
    const angle = heading + Math.PI + (i - (SPLINTERS - 1) / 2) * 0.6;
    return {
      ...at,
      height: 0.3,
      flight: { x: Math.cos(angle) * 0.7, y: Math.sin(angle) * 0.7 },
    };
  });
}
