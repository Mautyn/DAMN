import { Location } from './location.js';
import { Tile, type TileMap } from './map.js';
import { TICKS_PER_SECOND, type Vector } from './movement.js';

export const LOCATION_NAMES: Record<Location, string> = {
  [Location.town]: 'Wellrim',
  [Location.outlands]: 'Outlands',
  [Location.crypt]: 'Sunken Crypt',
  [Location.nest]: 'Striga’s Nest',
  [Location.bottom]: 'Bottom of the Well',
};

/** How long the teleport to town charges. The player can still move, fight and die meanwhile. */
export const TELEPORT_TICKS = 1.5 * TICKS_PER_SECOND;

/** How long the well that an elite monster opens stays open. */
export const PORTAL_TICKS = 60 * TICKS_PER_SECOND;

/** Where the wells on the map of each location lead. Dungeons have none. */
const WELLS: Partial<Record<Location, Location>> = {
  [Location.town]: Location.outlands,
  [Location.outlands]: Location.town,
};

/** The tiles a well takes, around its bottom middle tile. */
const WELL = { left: 1, right: 1, above: 2 };
/** From the edge of a well to the point under the player's feet, in tiles. */
const REACH = 1;
/** From the middle of an open portal to the point under the player's feet, in tiles. */
const PORTAL_REACH = 1.5;

/** A well that opened during play, unlike those on the map. It lies flat on the ground. */
export interface PortalState extends Vector {
  id: number;
  to: Location;
  /** Whether nobody else can enter right now. */
  isFull: boolean;
}

const outside = (value: number, min: number, max: number) => Math.max(min - value, value - max, 0);

/** Where a player standing on this point can go by the wells of the map, or null without one. */
export function wellAt(map: TileMap, location: Location, { x, y }: Vector): Location | null {
  // Every tile whose well could be that close.
  const left = Math.floor(x - REACH - WELL.right) - 1;
  const right = Math.floor(x + REACH + WELL.left);
  const top = Math.floor(y - REACH) - 1;
  const bottom = Math.floor(y + REACH + WELL.above);
  for (let ty = top; ty <= bottom; ty++)
    for (let tx = left; tx <= right; tx++) {
      if (map.at(tx, ty) !== Tile.well) continue;
      const dx = outside(x, tx - WELL.left, tx + 1 + WELL.right);
      const dy = outside(y, ty - WELL.above, ty + 1);
      if (dx ** 2 + dy ** 2 <= REACH ** 2) return WELLS[location] ?? null;
    }
  return null;
}

/** The nearest open portal within reach of a player standing on this point, or null. */
export function portalAt<T extends PortalState>(portals: Iterable<T>, { x, y }: Vector): T | null {
  let found: T | null = null;
  let closest = PORTAL_REACH;
  for (const portal of portals) {
    const away = Math.hypot(portal.x - x, portal.y - y);
    if (away > closest) continue;
    found = portal;
    closest = away;
  }
  return found;
}
