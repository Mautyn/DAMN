import type { Vector } from '@damn/shared';

/** Pixels per tile. */
export const TILE = 16;
/** Radians per second while a key is held: a full turn takes five seconds. */
const TURN_SPEED = (2 * Math.PI) / 5;
/** How quickly the camera starts and stops turning, so that it does not jerk. */
const EASING_SECONDS = 0.05;
/** How quickly it goes back to where north is up. */
const RESET_SECONDS = 0.08;
/** Slower than this, in radians per second, it stands still. */
const MIN_SPEED = 0.02;
/** Closer than this to north it is north. */
const MIN_ANGLE = 0.002;
/** A longer pause, such as a hidden tab, is not turned off afterwards. */
const MAX_FRAME_SECONDS = 0.1;

const NOWHERE: Vector = { x: 0, y: 0 };

/**
 * Where things of the world are on the screen. The ground turns around the player and everything
 * that stands on it stays upright, so only its place changes.
 *
 * A place is in art pixels, on whole screen pixels. Those of things that stand still keep their
 * distances while the camera moves, or they would shake against each other.
 */
export function createView() {
  /** How far the world is turned clockwise on the screen, in radians, from -π to π. */
  let angle = 0;
  let cos = 1;
  let sin = 0;
  let speed = 0;
  let resetting = false;
  /** The point of the world that all places are measured from. */
  let pivot = NOWHERE;
  /** Screen pixels per art pixel. */
  let scale = 1;
  let version = 0;

  /** From a direction in the world to one on the screen. */
  const toScreen = ({ x, y }: Vector): Vector => ({ x: x * cos - y * sin, y: x * sin + y * cos });
  /** From a direction on the screen to one in the world. */
  const toWorld = ({ x, y }: Vector): Vector => ({ x: x * cos + y * sin, y: y * cos - x * sin });
  const fromPivot = ({ x, y }: Vector) => toScreen({ x: x - pivot.x, y: y - pivot.y });
  const snap = (tiles: number) => Math.round(tiles * TILE * scale) / scale;

  return {
    toScreen,
    toWorld,
    angle: () => angle,
    /** Changes whenever things that stand still have to be placed again. */
    version: () => version,

    resize(pixels: number) {
      scale = pixels;
      version++;
    },

    /** Turns back to where north is up, the shorter way. */
    reset() {
      resetting = true;
    },

    /** Advances by a frame. `rotation` is -1 to turn left, 1 to turn right, around `centre`. */
    update(seconds: number, rotation: number, centre: Vector) {
      const time = Math.min(seconds, MAX_FRAME_SECONDS);
      const before = angle;
      if (rotation !== 0) resetting = false;
      if (resetting) {
        speed = 0;
        angle *= Math.exp(-time / RESET_SECONDS);
        if (Math.abs(angle) < MIN_ANGLE) {
          angle = 0;
          resetting = false;
        }
      } else {
        // When the camera turns right, the world turns left.
        const wanted = -rotation * TURN_SPEED;
        speed = wanted + (speed - wanted) * Math.exp(-time / EASING_SECONDS);
        if (rotation === 0 && Math.abs(speed) < MIN_SPEED) speed = 0;
        angle += speed * time;
        if (angle > Math.PI) angle -= 2 * Math.PI;
        if (angle < -Math.PI) angle += 2 * Math.PI;
      }
      if (angle === before) return;
      cos = Math.cos(angle);
      sin = Math.sin(angle);
      // Measured from the middle of the turn, everything moves smoothly in its own circle.
      pivot = centre;
      version++;
    },

    /** The place of a point on the ground, moved by `offset` on the screen. Both in tiles. */
    place(point: Vector, offset = NOWHERE): Vector {
      const { x, y } = fromPivot(point);
      return { x: snap(x + offset.x), y: snap(y + offset.y) };
    },

    /** The place of the north-west corner of the map. */
    origin(): Vector {
      const { x, y } = fromPivot(NOWHERE);
      return { x: x * TILE, y: y * TILE };
    },

    /** The point on the ground at a place. */
    pointAt({ x, y }: Vector): Vector {
      const point = toWorld({ x: x / TILE, y: y / TILE });
      return { x: point.x + pivot.x, y: point.y + pivot.y };
    },

    /** How near a point on the ground is, to tell what covers what. */
    depth: (point: Vector) => fromPivot(point).y,

    /**
     * Where the picture of something stands that takes a rectangle of the ground around `centre`:
     * how far below its centre its feet are, and how much nearer it is than its centre, in tiles.
     */
    standing(width: number, depth: number) {
      const across = cos ** 2 - sin ** 2;
      return {
        feet: Math.sqrt((width * sin) ** 2 + (depth * cos) ** 2) / 2,
        // From the side that faces the player. Seen by a corner, its middle is what counts.
        nearer: (depth * Math.max(0, across) + width * Math.max(0, -across)) / 2,
      };
    },
  };
}
export type View = ReturnType<typeof createView>;
