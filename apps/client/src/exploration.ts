import { DARKNESS, isDungeon, Tile, TileMap, type Vector } from '@damn/shared';
import type { WorldMessage } from './connection.js';

/** How far a player sees in a dungeon, in tiles. More than any monster and any weapon reaches. */
export const SIGHT = 12;
/** What nobody sees through. Whatever stands on the floor hides nothing. */
const OPAQUE = new Set<Tile>([
  Tile.wall,
  Tile.crackedWall,
  Tile.logWall,
  Tile.brickWall,
  Tile.earthWall,
  Tile.rootWall,
  Tile.palaceWall,
]);

/**
 * What the player and the party have seen of a dungeon. Everything else stays dark, on the ground
 * and on the minimap, so that nobody knows the way to the boss. Other places are known from the
 * start.
 */
export function createExploration() {
  /** Null where there is nothing to discover. */
  let map: TileMap | null = null;
  let known = new Uint8Array(0);
  /** The tiles from which someone has looked around. */
  let visited = new Set<number>();
  let sight = SIGHT;
  const listeners: ((tiles: Vector[]) => void)[] = [];

  /** Looks around from this point: over the floor up to `sight` away, and at the walls next to it. */
  function look(position: Vector) {
    if (!map) return;
    const { width, height } = map;
    const start = Math.floor(position.y) * width + Math.floor(position.x);
    if (visited.has(start)) return;
    visited.add(start);
    const found: Vector[] = [];
    const queue = [start];
    const seen = new Set(queue);
    for (const from of queue) {
      const x = from % width;
      const y = (from - x) / width;
      if (!known[from]) {
        known[from] = 1;
        found.push({ x, y });
      }
      if (OPAQUE.has(map.at(x, y))) continue;
      for (let ny = y - 1; ny <= y + 1; ny++)
        for (let nx = x - 1; nx <= x + 1; nx++) {
          const next = ny * width + nx;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height || seen.has(next)) continue;
          if (Math.hypot(nx + 0.5 - position.x, ny + 0.5 - position.y) > sight) continue;
          seen.add(next);
          queue.push(next);
        }
    }
    if (found.length > 0) for (const listener of listeners) listener(found);
  }

  return {
    receive(message: WorldMessage) {
      if (message.t === 'entered') {
        const { location, width, height, tiles } = message;
        // The same tiles as those of the scene, which changes them during play.
        map = isDungeon(location) ? new TileMap(width, height, tiles) : null;
        known = new Uint8Array(map ? width * height : 0);
        visited = new Set();
        sight = SIGHT;
      }
      if (message.t === 'descent' && message.curses.includes('darkness')) sight = SIGHT * DARKNESS;
      // Whatever has just changed, such as a wall that is gone, may show more from the same place.
      if (message.t === 'tiles') visited.clear();
      if (message.t === 'party')
        for (const member of message.members) if (member.isHere) look(member);
    },
    look,
    isKnown(x: number, y: number) {
      if (!map) return true;
      return x >= 0 && y >= 0 && x < map.width && y < map.height && known[y * map.width + x] === 1;
    },
    /** Calls back with the tiles that have just been seen for the first time. */
    onFound(listener: (tiles: Vector[]) => void) {
      listeners.push(listener);
    },
  };
}
export type Exploration = ReturnType<typeof createExploration>;
