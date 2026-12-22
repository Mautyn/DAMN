import { isBlocked, middleOf, type TileMap, type Vector } from '@damn/shared';

/** How far to look for a way around, in tiles. More than any monster strays from its home. */
const RADIUS = 32;
const SIZE = 2 * RADIUS + 1;
/** Distance between the checked points of a straight line, in tiles. */
const STEP = 0.2;
const DIRECTIONS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

/** Whether a character can walk straight from one point to the other. */
export function isClear(map: TileMap, from: Vector, to: Vector) {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / STEP);
  for (let i = 1; i <= steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / steps;
    const y = from.y + ((to.y - from.y) * i) / steps;
    if (isBlocked(map, x, y)) return false;
  }
  return true;
}

/**
 * Where to walk straight to in order to get closer to `to` around the walls. Returns null when
 * there is no way, or only a very long one.
 */
export function nextWaypoint(map: TileMap, from: Vector, to: Vector): Vector | null {
  if (isClear(map, from, to)) return to;

  // A breadth-first search over tiles, from the end, so that following it leads there.
  const left = Math.floor(from.x) - RADIUS;
  const top = Math.floor(middleOf(from).y) - RADIUS;
  const start = RADIUS * SIZE + RADIUS;
  const endX = Math.floor(to.x) - left;
  const endY = Math.floor(middleOf(to).y) - top;
  if (endX < 0 || endY < 0 || endX >= SIZE || endY >= SIZE) return null;
  const end = endY * SIZE + endX;
  /** The next tile on the way to the end, by tile. -1 means not visited. */
  const next = new Int32Array(SIZE * SIZE).fill(-1);
  next[end] = end;
  const queue = [end];
  for (const tile of queue) {
    if (tile === start) break;
    const x = tile % SIZE;
    const y = Math.floor(tile / SIZE);
    for (const [dx, dy] of DIRECTIONS) {
      const nx = x + dx;
      const ny = y + dy;
      const neighbour = ny * SIZE + nx;
      if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE || next[neighbour] !== -1) continue;
      if (map.isSolid(left + nx, top + ny)) continue;
      next[neighbour] = tile;
      queue.push(neighbour);
    }
  }
  if (next[start] === -1) return null;

  // The farthest point of the way that can be reached straight, which cuts the corners.
  let waypoint: Vector | null = null;
  for (let tile = start; tile !== end;) {
    tile = next[tile] as number;
    // Where the body is in the middle of the tile.
    const point = { x: left + (tile % SIZE) + 0.5, y: top + Math.floor(tile / SIZE) + 0.7 };
    if (waypoint && !isClear(map, from, point)) break;
    waypoint = point;
  }
  return waypoint ?? to;
}
