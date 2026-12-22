import { Location } from './location.js';
import { Tile, type TileMap } from './map.js';
import { TICKS_PER_SECOND, type Vector } from './movement.js';

export const LOCATION_NAMES: Record<Location, string> = {
  [Location.town]: 'Wellrim',
  [Location.outlands]: 'Outlands',
  [Location.vault]: 'Vault',
};

/** How long the teleport to town charges. The player can still move, fight and die meanwhile. */
export const TELEPORT_TICKS = 1.5 * TICKS_PER_SECOND;

/** Where the passages of each location lead. The door of the vault is a well set in a wall. */
const PORTALS: Record<Location, [Tile, Location][]> = {
  [Location.town]: [
    [Tile.well, Location.outlands],
    [Tile.vault, Location.vault],
  ],
  [Location.outlands]: [[Tile.well, Location.town]],
  [Location.vault]: [[Tile.well, Location.town]],
};

/** The tiles an object takes, around its bottom middle tile. */
const SIZES = {
  [Tile.well]: { left: 1, right: 1, above: 2 },
  [Tile.vault]: { left: 2, right: 2, above: 3 },
  [Tile.chest]: { left: 1, right: 1, above: 1 },
} as Partial<Record<Tile, { left: number; right: number; above: number }>>;
/** From the edge of an object to the point under the player's feet, in tiles. */
const REACH = 1;

const outside = (value: number, min: number, max: number) => Math.max(min - value, value - max, 0);

/** Whether a player standing on this point can use an object of this kind. */
function isBy(map: TileMap, object: Tile, { x, y }: Vector) {
  const { left, right, above } = SIZES[object] ?? { left: 0, right: 0, above: 0 };
  // Every tile whose object could be that close.
  const fromX = Math.floor(x - REACH - right) - 1;
  const toX = Math.floor(x + REACH + left);
  const fromY = Math.floor(y - REACH) - 1;
  const toY = Math.floor(y + REACH + above);
  for (let ty = fromY; ty <= toY; ty++)
    for (let tx = fromX; tx <= toX; tx++) {
      if (map.at(tx, ty) !== object) continue;
      const dx = outside(x, tx - left, tx + 1 + right);
      const dy = outside(y, ty - above, ty + 1);
      if (dx ** 2 + dy ** 2 <= REACH ** 2) return true;
    }
  return false;
}

/** Where a player standing on this point can go, or null when no passage is within reach. */
export function portalAt(map: TileMap, location: Location, position: Vector): Location | null {
  return PORTALS[location].find(([object]) => isBy(map, object, position))?.[1] ?? null;
}

/** Whether a player standing on this point can open the chest of the vault. */
export const isByChest = (map: TileMap, position: Vector) => isBy(map, Tile.chest, position);
