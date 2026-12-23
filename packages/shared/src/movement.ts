import { Tile, type TileMap } from './map.js';

/**
 * Walking happens in steps of one server tick. The client predicts its own steps with this very
 * code, so it must give bit-identical results everywhere. Of the Math functions, only those with
 * an exactly specified result are safe here: `Math.sqrt` is, `Math.hypot` is not.
 */
export const TICKS_PER_SECOND = 20;

export interface Vector {
  x: number;
  y: number;
}

/** The part of a character that collides: a box standing on the point under its feet. */
const HALF_WIDTH = 0.3;
const HEIGHT = 0.4;
/** How many times faster players walk on a road. */
export const ROAD_PACE = 1.5;
/** Touching a wall is not overlapping it, also after rounding errors. */
const EPSILON = 1e-6;

/** Tiles overlapped by the range, as the first and the last index. */
const span = (from: number, to: number) =>
  [Math.floor(from + EPSILON), Math.ceil(to - EPSILON) - 1] as const;

/** Whether a character overlaps a solid tile when it stands on this point. */
export function isBlocked(map: TileMap, x: number, y: number) {
  const [left, right] = span(x - HALF_WIDTH, x + HALF_WIDTH);
  const [top, bottom] = span(y - HEIGHT, y);
  for (let ty = top; ty <= bottom; ty++)
    for (let tx = left; tx <= right; tx++) if (map.isSolid(tx, ty)) return true;
  return false;
}

/**
 * Moves a character by one tick and stops it at walls. Each axis moves separately, so walking
 * into a wall at an angle slides along it. A step is always shorter than a tile, so it cannot
 * jump over a wall. The speed is in tiles per second.
 */
export function walk(map: TileMap, from: Vector, direction: Vector, speed: number): Vector {
  // Shortened to length 1, so that walking diagonally is not faster.
  const length = Math.max(1, Math.sqrt(direction.x ** 2 + direction.y ** 2));
  const distance = speed / TICKS_PER_SECOND / length;
  let { x, y } = from;

  const dx = direction.x * distance;
  if (dx > 0 && isBlocked(map, x + dx, y)) x = Math.floor(x + dx + HALF_WIDTH) - HALF_WIDTH;
  else if (dx < 0 && isBlocked(map, x + dx, y)) x = Math.ceil(x + dx - HALF_WIDTH) + HALF_WIDTH;
  else x += dx;

  const dy = direction.y * distance;
  if (dy > 0 && isBlocked(map, x, y + dy)) y = Math.floor(y + dy);
  else if (dy < 0 && isBlocked(map, x, y + dy)) y = Math.ceil(y + dy - HEIGHT) + HEIGHT;
  else y += dy;

  return { x, y };
}

/** How many times faster than elsewhere players walk on these tiles. */
const PACES: Partial<Record<Tile, number>> = {
  [Tile.road]: ROAD_PACE,
  [Tile.brambles]: 0.65,
  [Tile.web]: 0.6,
};

/** How many times faster than elsewhere a player walks from this point. */
export const paceAt = (map: TileMap, { x, y }: Vector) =>
  PACES[map.at(Math.floor(x), Math.floor(y))] ?? 1;

/**
 * Moves a player by one tick, faster if it starts on a road and slower in a web. The faster step is made
 * of parts no longer than an ordinary one, because a single long one could jump over a wall. Monsters only ever `walk`.
 */
export function stride(map: TileMap, from: Vector, direction: Vector, speed: number): Vector {
  let at = from;
  for (let left = paceAt(map, from); left > 0; left--)
    at = walk(map, at, direction, speed * Math.min(1, left));
  return at;
}
