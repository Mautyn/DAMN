import type { TileMap } from './map.js';
import type { Vector } from './movement.js';

/** What a projectile looks like. One byte on the wire. */
export const Look = { pickaxe: 0, droplet: 1 } as const;
export type Look = (typeof Look)[keyof typeof Look];

/** How a projectile flies, whoever fired it. */
export interface Ballistics {
  look: Look;
  /** Tiles per second. */
  speed: number;
  /** In tiles. */
  range: number;
  /** Whether it flies on through everything it hits. */
  piercing: boolean;
  /** Whether a monster fired it. Then it hits players, and otherwise only monsters. */
  hostile: boolean;
}

/** Everything needed to replay a whole flight, so it is sent only once. */
export interface Shot extends Ballistics {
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

export interface Weapon extends Volley {
  /** Shots per second, before the shooter's dexterity. */
  rate: number;
}

/** The only weapon until the other classes get theirs. */
export const PICKAXE: Weapon = {
  look: Look.pickaxe,
  speed: 12,
  range: 4.5,
  piercing: true,
  hostile: false,
  damage: 36,
  rate: 1.1,
  projectiles: 1,
  spread: 0,
};

/** How close to the middle of a target a projectile has to pass, in tiles. */
export const HIT_RADIUS = 0.5;
/** From the point under the feet to the middle of the box that collides with walls. */
const MIDDLE = 0.2;

/** The point of a character that shoots and gets hit. It is never inside a wall. */
export const middleOf = ({ x, y }: Vector): Vector => ({ x, y: y - MIDDLE });

/** The projectiles of one shot, spread evenly around the angle. */
export function volley(fired: Volley, shooter: Vector, angle: number): Shot[] {
  const { look, speed, range, piercing, hostile, projectiles, spread } = fired;
  return Array.from({ length: projectiles }, (_, i) => ({
    ...middleOf(shooter),
    angle: angle + (i - (projectiles - 1) / 2) * spread,
    look,
    speed,
    range,
    piercing,
    hostile,
  }));
}

/** A shot on a map: a straight line that ends at a wall or at the end of the range. */
export class Flight {
  private readonly direction: Vector;
  /** In tiles. */
  readonly length: number;

  constructor(
    map: TileMap,
    readonly shot: Shot,
  ) {
    this.direction = { x: Math.cos(shot.angle), y: Math.sin(shot.angle) };
    this.length = distanceToWall(map, shot, this.direction, shot.range);
  }

  /** Where the projectile is after flying this far. */
  at(distance: number): Vector {
    return {
      x: this.shot.x + this.direction.x * distance,
      y: this.shot.y + this.direction.y * distance,
    };
  }

  /**
   * Checks the part of the flight between two distances, so that a fast projectile cannot jump
   * over a target. Returns how far the projectile is when it hits, or null when it misses.
   */
  hit(target: Vector, from: number, to: number): number | null {
    const middle = middleOf(target);
    const along =
      (middle.x - this.shot.x) * this.direction.x + (middle.y - this.shot.y) * this.direction.y;
    const { x, y } = this.at(along);
    const halfChord = Math.sqrt(HIT_RADIUS ** 2 - (x - middle.x) ** 2 - (y - middle.y) ** 2);
    // When the line misses the target completely, this is NaN and both comparisons fail.
    const touches = along - halfChord <= to && along + halfChord >= from;
    return touches ? Math.max(from, along - halfChord) : null;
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
