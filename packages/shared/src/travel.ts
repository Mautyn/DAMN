import { secretOf } from './dungeon.js';
import { Location } from './location.js';
import { Tile, type TileMap } from './map.js';
import { TICKS_PER_SECOND, type Vector } from './movement.js';
import type { Shop } from './shop.js';
import { zoneAt } from './zone.js';

export const LOCATION_NAMES: Record<Location, string> = {
  [Location.town]: 'Wellrim',
  [Location.outlands]: 'Outlands',
  [Location.vault]: 'Vault',
  [Location.mootHall]: 'Moot Hall',
  [Location.crypt]: 'Sunken Crypt',
  [Location.nest]: 'Striga’s Nest',
  [Location.bottom]: 'Bottom of the Well',
  [Location.barn]: 'Harvest Barn',
  [Location.warren]: 'Ghoul Warren',
  [Location.hollow]: 'Spore Hollow',
  [Location.rootwood]: 'Rootwood',
  [Location.loom]: 'Kikimora’s Loom',
  [Location.fen]: 'Lantern Fen',
  [Location.field]: 'Noonday Field',
  [Location.hoard]: 'Dragon’s Hoard',
  [Location.nightmares]: 'House of Nightmares',
  [Location.treasury]: 'Deathless Treasury',
};

/** The name of the place this many tiles from the middle of a location: in the Outlands the zone. */
export const placeName = (location: Location, distance: number): string =>
  location === Location.outlands ? zoneAt(distance).name : LOCATION_NAMES[location];

/**
 * How long the teleport to town, or to another player, charges. Walking stops it. The player can still fight and die
 * meanwhile.
 */
export const TELEPORT_TICKS = 1.5 * TICKS_PER_SECOND;

/** How long a player who has just teleported to another waits before the next time. */
export const FOLLOW_PAUSE_TICKS = 10 * TICKS_PER_SECOND;

/** For how long monsters neither see nor hit a player who has just teleported to another. */
export const ARRIVAL_TICKS = 2 * TICKS_PER_SECOND;

/** How long the well that an elite monster opens stays open. */
export const PORTAL_TICKS = 60 * TICKS_PER_SECOND;

/**
 * Where the wells on the map of each location lead. The door of the vault is a well set in a wall,
 * the way out of it is a hatch, the Moot Hall has ordinary doors, and dungeons have none.
 */
const WELLS: Partial<Record<Location, [Tile, Location][]>> = {
  [Location.town]: [
    [Tile.well, Location.outlands],
    [Tile.vault, Location.vault],
    [Tile.mootHall, Location.mootHall],
  ],
  [Location.outlands]: [[Tile.well, Location.town]],
  [Location.vault]: [[Tile.vaultHatch, Location.town]],
  [Location.mootHall]: [[Tile.doormat, Location.town]],
};

/** The tiles an object takes, around its bottom middle tile. */
const SIZES = {
  [Tile.well]: { left: 1, right: 1, above: 2 },
  [Tile.vault]: { left: 2, right: 2, above: 3 },
  [Tile.chest]: { left: 1, right: 1, above: 1 },
  [Tile.rankingBoard]: { left: 1, right: 1, above: 1 },
  [Tile.reeve]: { left: 1, right: 1, above: 1 },
  [Tile.stallMagic]: { left: 1, right: 1, above: 2 },
  [Tile.stallCloth]: { left: 1, right: 1, above: 2 },
} as Partial<Record<Tile, { left: number; right: number; above: number }>>;
/** From the edge of an object to the point under the player's feet, in tiles. */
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

/**
 * The tile of an object of this kind that a player standing on this point can use, and how far its
 * edge is, or null.
 */
function objectAt(map: TileMap, object: Tile, { x, y }: Vector) {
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
      const away = Math.hypot(dx, dy);
      if (away <= REACH) return { x: tx, y: ty, away };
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

/** Where the nearest well of the map within reach of this point leads, or null without one. */
export function wellAt(map: TileMap, location: Location, position: Vector): Location | null {
  const near = (WELLS[location] ?? []).flatMap(([object, to]) => {
    const found = objectAt(map, object, position);
    return found ? [{ to, away: found.away }] : [];
  });
  return near.toSorted((a, b) => a.away - b.away)[0]?.to ?? null;
}

/** The tile of the chest of a lair next to a player standing on this point, or null. */
export function lairChestAt(map: TileMap, position: Vector): Vector | null {
  const chest = objectAt(map, Tile.lairChest, position);
  return chest && { x: chest.x, y: chest.y };
}

/** The tile of an object that opens a secret next to a player standing on this point, or null. */
export function touchableAt(map: TileMap, location: Location, position: Vector): Vector | null {
  const condition = secretOf(location)?.condition;
  return condition?.by === 'touch' ? objectAt(map, condition.object, position) : null;
}

/** Whether a player standing on this point is next to the wall that hides a secret boss. */
export const isByCrack = (map: TileMap, position: Vector) =>
  objectAt(map, Tile.crackedWall, position) !== null;

/** Whether a player standing on this point can open the chest of the vault. */
export const isByChest = (map: TileMap, position: Vector) =>
  objectAt(map, Tile.chest, position) !== null;

/** Whether a player standing on this point can talk to the reeve about the daily missions. */
export const isByReeve = (map: TileMap, position: Vector) =>
  objectAt(map, Tile.reeve, position) !== null;

/** The shop of the stall next to a player standing on this point, or null. */
export function stallAt(map: TileMap, position: Vector): Shop | null {
  if (objectAt(map, Tile.stallMagic, position)) return 'potions';
  return objectAt(map, Tile.stallCloth, position) && 'dyes';
}

/** Whether a player standing on this point can read the ranking board. */
export const isByBoard = (map: TileMap, position: Vector) =>
  objectAt(map, Tile.rankingBoard, position) !== null;
