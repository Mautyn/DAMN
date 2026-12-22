import type { TileMap } from './map.js';
import type { Vector } from './movement.js';

/** What a projectile looks like. One byte on the wire. */
export const Look = {
  pickaxe: 0,
  droplet: 1,
  slash: 2,
  arrow: 3,
  dagger: 4,
  bolt: 5,
  leaf: 6,
  // For weapons of players
  axe: 7,
  fireball: 8,
  icicle: 9,
  raven: 10,
  star: 11,
  quarrel: 12,
  spike: 13,
  // For monsters
  bone: 14,
  feather: 15,
  sickle: 16,
  fang: 17,
  spore: 18,
  thorn: 19,
  needle: 20,
  wisp: 21,
  bubble: 22,
  trident: 23,
  claw: 24,
  spark: 25,
  flame: 26,
  horn: 27,
  eye: 28,
  skull: 29,
} as const;
export type Look = (typeof Look)[keyof typeof Look];

/** What a course may do besides going straight ahead. Everything can be combined. */
export interface Course {
  /**
   * The speed at the start, as a multiple of the average. It changes evenly, and the end is as much
   * below the average as the start is above it. From 0 to 2.
   */
  start?: number;
  /** Swings from side to side: how far in tiles, and how many times over the whole flight. */
  swing?: { width: number; times: number };
  /** How sharply it turns clockwise, in radians per tile. */
  bend?: number;
  /** Turns back at the end of the range and flies to where it started. */
  returns?: boolean;
  /** Whether every other projectile of a volley does it as in a mirror. */
  alternates?: boolean;
}

/** The ways projectiles fly, for weapons, monsters and bosses alike. One byte on the wire. */
export const Motion = {
  straight: 0,
  dart: 1,
  heave: 2,
  settle: 3,
  weave: 4,
  snake: 5,
  swirl: 6,
  cross: 7,
  boomerang: 8,
  loop: 9,
} as const;
export type Motion = (typeof Motion)[keyof typeof Motion];

export const COURSES: Record<Motion, Course> = {
  [Motion.straight]: {},
  /** Speeds up. */
  [Motion.dart]: { start: 0.5 },
  /** Thrown hard, then slows down. */
  [Motion.heave]: { start: 1.5 },
  /** Almost stops at the end and hangs in the air. */
  [Motion.settle]: { start: 1.9 },
  /** A narrow wave. Two of them make a braid that still hits one target all the way. */
  [Motion.weave]: { swing: { width: 0.3, times: 2 }, alternates: true },
  /** A wide wave. */
  [Motion.snake]: { swing: { width: 0.9, times: 1.5 }, alternates: true },
  /** Curves to one side, so a ring turns like a wheel. */
  [Motion.swirl]: { bend: 0.2 },
  /** Neighbours curve towards each other, or a ring makes a lattice. */
  [Motion.cross]: { bend: 0.25, alternates: true },
  /** There and back along the same line. */
  [Motion.boomerang]: { returns: true },
  /** Goes out on one side and comes back on the other. */
  [Motion.loop]: { returns: true, swing: { width: 1.2, times: 1 }, alternates: true },
};

/** How a projectile flies, whoever fired it. */
export interface Ballistics {
  look: Look;
  /** The way it flies. Straight ahead when left out. */
  motion?: Motion;
  /** Tiles per second, on average. */
  speed: number;
  /** How far it gets, in tiles. One that returns flies this far twice. */
  range: number;
  /** Whether it flies on through everything it hits. */
  piercing: boolean;
  /** Whether a monster fired it. Then it hits players, and otherwise only monsters. */
  hostile: boolean;
}

/** Everything needed to replay a whole flight, so it is sent only once. */
export interface Shot extends Ballistics {
  motion: Motion;
  /** Whether it turns and swings to the other side. */
  mirrored: boolean;
  /** Where it starts, on the ground. */
  x: number;
  y: number;
  /** In radians. 0 is right and a quarter turn is down. */
  angle: number;
}

/** Projectiles fired at the same moment. */
export interface Volley extends Ballistics {
  /** Of each projectile, before the formulas in `formulas.ts`. */
  damage: number;
  projectiles: number;
  /** The angle between neighbouring projectiles, in radians. */
  spread: number;
}

/** How close to the middle of a target a projectile has to pass, in tiles. */
export const HIT_RADIUS = 0.5;
/** From the point under the feet to the middle of the box that collides with walls. */
const MIDDLE = 0.2;

/** The point of a character that shoots and gets hit. It is never inside a wall. */
export const middleOf = ({ x, y }: Vector): Vector => ({ x, y: y - MIDDLE });

/** The projectiles of one shot, spread evenly around the angle. */
export function volley(fired: Volley, shooter: Vector, angle: number): Shot[] {
  const { look, motion = Motion.straight, speed, range, piercing, hostile } = fired;
  const { projectiles, spread } = fired;
  return Array.from({ length: projectiles }, (_, i) => ({
    ...middleOf(shooter),
    angle: angle + (i - (projectiles - 1) / 2) * spread,
    look,
    motion,
    mirrored: !!COURSES[motion].alternates && i % 2 === 1,
    speed,
    range,
    piercing,
    hostile,
  }));
}

/** Curves are flown as a chain of straight lines, each about this long in tiles. */
const SEGMENT = 0.25;

/** Where a shot is after flying this part of its course, 0 to 1, if there are no walls. */
function pointOf({ x, y, angle, motion, mirrored, range }: Shot, part: number): Vector {
  const { bend = 0, swing, returns } = COURSES[motion];
  // On the way back it slows down before the turn instead of bouncing off nothing.
  const along = range * (returns ? Math.sin(Math.PI * part) : part);
  const turned = bend * along;
  let ahead = bend === 0 ? along : Math.sin(turned) / bend;
  let aside = bend === 0 ? 0 : (1 - Math.cos(turned)) / bend;
  if (swing) {
    const away = swing.width * Math.sin(2 * Math.PI * swing.times * part);
    ahead -= away * Math.sin(turned);
    aside += away * Math.cos(turned);
  }
  if (mirrored) aside = -aside;
  return {
    x: x + ahead * Math.cos(angle) - aside * Math.sin(angle),
    y: y + ahead * Math.sin(angle) + aside * Math.cos(angle),
  };
}

/**
 * A shot on a map: its course until a wall or the end. A distance is measured along the course
 * without its swings, so it only grows, also on the way back.
 */
export class Flight {
  /** The corners of the course, evenly spaced in distance. */
  private readonly points: Vector[];
  /** The distance between two corners. */
  private readonly step: number;
  /** The distance at which it ends. */
  readonly length: number;
  /** The distance at which it would end without walls. */
  private readonly full: number;

  constructor(
    map: TileMap,
    readonly shot: Shot,
  ) {
    const { bend, swing, returns } = COURSES[shot.motion];
    this.full = shot.range * (returns ? 2 : 1);
    const segments = bend || swing || returns ? Math.max(1, Math.ceil(this.full / SEGMENT)) : 1;
    this.step = this.full / segments;
    this.points = Array.from({ length: segments + 1 }, (_, i) => pointOf(shot, i / segments));
    this.length = this.freeLength(map);
  }

  private freeLength(map: TileMap) {
    for (let i = 0; i < this.points.length - 1; i++) {
      const { from, x, y } = this.segment(i);
      // A corner may lie exactly on the edge of a wall.
      if (i > 0 && map.isSolid(Math.floor(from.x), Math.floor(from.y))) return i * this.step;
      const length = Math.hypot(x, y);
      if (length === 0) continue;
      const free = distanceToWall(map, from, { x: x / length, y: y / length }, length);
      if (free < length) return (i + free / length) * this.step;
    }
    return this.full;
  }

  /** Whether a wall ends it before the end of its course. */
  get hitsWall() {
    return this.length < this.full;
  }

  /** One of the straight lines: where it begins and how far it goes on each axis. */
  private segment(index: number) {
    const from = this.points[index] as Vector;
    const to = this.points[index + 1] as Vector;
    return { from, x: to.x - from.x, y: to.y - from.y };
  }

  private indexAt = (distance: number) =>
    Math.max(0, Math.min(this.points.length - 2, Math.floor(distance / this.step)));

  /** How far it has flown this long after the shot, or `length` when it is over. */
  distanceAfter(seconds: number) {
    const { start = 1 } = COURSES[this.shot.motion];
    const time = Math.min(1, (seconds * this.shot.speed) / this.full);
    return Math.min(this.length, this.full * time * (start + (1 - start) * time));
  }

  /** Where the projectile is after flying this far. */
  at(distance: number): Vector {
    const index = this.indexAt(distance);
    const { from, x, y } = this.segment(index);
    const part = distance / this.step - index;
    return { x: from.x + x * part, y: from.y + y * part };
  }

  /** Which way it flies there, in radians. */
  heading(distance: number) {
    const { x, y } = this.segment(this.indexAt(distance));
    return Math.atan2(y, x);
  }

  /**
   * Checks the part of the flight between two distances, so that a fast projectile cannot jump
   * over a target. Returns how far the projectile is when it hits, or null when it misses. A
   * target with a bigger radius is also taller, so its middle is higher above its feet.
   */
<<<<<<< HEAD
  hit(target: Vector, from: number, to: number, radius = HIT_RADIUS): number | null {
    const { x: middleX, y: middleY } = middleOf(target);
    const middle = { x: middleX, y: middleY - (radius - HIT_RADIUS) };
    const along =
      (middle.x - this.shot.x) * this.direction.x + (middle.y - this.shot.y) * this.direction.y;
    const { x, y } = this.at(along);
    const halfChord = Math.sqrt(radius ** 2 - (x - middle.x) ** 2 - (y - middle.y) ** 2);
    // When the line misses the target completely, this is NaN and both comparisons fail.
    const touches = along - halfChord <= to && along + halfChord >= from;
    return touches ? Math.max(from, along - halfChord) : null;
=======
  hit(target: Vector, from: number, to: number): number | null {
    const middle = middleOf(target);
    for (let i = this.indexAt(from); i <= this.indexAt(to); i++) {
      // The line enters and leaves the circle around the target at the roots of a quadratic
      // equation. Its variable is the part of the line that is behind.
      const line = this.segment(i);
      const x = line.from.x - middle.x;
      const y = line.from.y - middle.y;
      const a = line.x ** 2 + line.y ** 2;
      const b = x * line.x + y * line.y;
      const root = Math.sqrt(b ** 2 - a * (x ** 2 + y ** 2 - HIT_RADIUS ** 2));
      const enters = (i + (-b - root) / a) * this.step;
      const leaves = (i + (-b + root) / a) * this.step;
      const first = Math.max(from, i * this.step, enters);
      // When the line misses the target completely, this is NaN and the comparison fails.
      if (first <= Math.min(to, (i + 1) * this.step, leaves)) return first;
    }
    return null;
>>>>>>> origin/claude/project-thread-9v8jkz
  }
}

/** Whether a projectile can fly from one character to the other without meeting a wall. */
export function isInSight(map: TileMap, a: Vector, b: Vector) {
  const from = middleOf(a);
  const x = b.x - a.x;
  const y = b.y - a.y;
  const distance = Math.hypot(x, y);
  if (distance === 0) return true;
  const direction = { x: x / distance, y: y / distance };
  return distanceToWall(map, from, direction, distance) === distance;
}

/** Visits the tiles along a ray one by one until a solid one, but not farther than `range`. */
function distanceToWall(map: TileMap, from: Vector, direction: Vector, range: number) {
  let x = Math.floor(from.x);
  let y = Math.floor(from.y);
  /** Distance along the ray to the next vertical and horizontal edge between tiles. */
  let nextX = edge(from.x - x, direction.x);
  let nextY = edge(from.y - y, direction.y);
  for (;;) {
    const distance = Math.min(nextX, nextY);
    if (distance >= range) return range;
    if (nextX < nextY) {
      x += Math.sign(direction.x);
      nextX += Math.abs(1 / direction.x);
    } else {
      y += Math.sign(direction.y);
      nextY += Math.abs(1 / direction.y);
    }
    if (map.isSolid(x, y)) return distance;
  }
}

/** Distance along a ray to the edge of the tile it starts in, on one axis. */
function edge(offset: number, direction: number) {
  if (direction === 0) return Infinity;
  return (direction > 0 ? 1 - offset : offset) / Math.abs(direction);
}
