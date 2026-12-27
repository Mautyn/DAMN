import {
  ADMIN_ITEMS,
  ARRIVAL_TICKS,
  ELIXIR_LIMITS,
  isBlocked,
  isDungeon,
  Location,
  LOCATION_NAMES,
  MAX_LEVEL,
  MONSTER_FREE,
  ZONES,
  type AdminOrder,
  type Vector,
} from '@damn/shared';
import { heal } from './combat.js';
import type { Bearer, Inventory } from './items.js';
import { clearActions, type Passage } from './travel.js';
import { Portal, type Instance, type Player } from './world.js';

/** What admins do to their own characters to test the game. The game checks who is an admin. */

/** Nobody lands closer than this to a monster, in tiles, if there is such a place. */
const ELBOW_ROOM = 8;
const TRIES = 300;
/** How far from the edge of the map the last zone ends for whoever lands in it, in tiles. */
const EDGE = 12;

/** Puts a player somewhere else in the same place, where monsters leave them alone for a moment. */
function move(player: Player, to: Vector) {
  clearActions(player);
  Object.assign(player, { x: to.x, y: to.y });
  player.arrival = ARRIVAL_TICKS;
}

/** Somewhere halfway between the borders of a zone, or null when there is no such zone. */
export function spotInZone({ map, monsters }: Instance, index: number): Vector | null {
  const zone = ZONES[index];
  if (!zone) return null;
  const centre = map.width / 2;
  const from = Math.max(MONSTER_FREE, zone.from);
  const to = ZONES[index + 1]?.from ?? centre - EDGE;
  let found: Vector | null = null;
  for (let i = 0; i < TRIES; i++) {
    const angle = Math.random() * 2 * Math.PI;
    const distance = (from + to) / 2;
    const x = centre + Math.cos(angle) * distance;
    const y = centre + Math.sin(angle) * distance;
    if (isBlocked(map, x, y)) continue;
    found = { x, y };
    if ([...monsters].every((other) => Math.hypot(other.x - x, other.y - y) > ELBOW_ROOM)) break;
  }
  return found;
}

/** Does what an admin has asked for. Ignores numbers that make no sense. */
export function obey(
  playing: Bearer,
  { order, value }: { order: AdminOrder; value: number },
  inventory: Inventory,
  /** Moves the character to another location, which changes `playing.instance`. */
  travel: (to: Passage) => void,
) {
  const { player } = playing;
  if (player.isDead) return;

  const setLevel = (level: number) => {
    player.progress.level = level;
    player.progress.xp = 0;
    player.mustSave = true;
    heal(player);
  };
  const go = (to: Location) => {
    // Always a new copy of a dungeon, so that nobody lands in the middle of someone else's.
    const portal = isDungeon(to) ? new Portal(0, to, 0, 0, Infinity) : undefined;
    travel(portal ? { to, portal } : { to });
  };

  switch (order) {
    case 'level':
      if (value >= 1 && value <= MAX_LEVEL) setLevel(value);
      break;
    case 'stats':
      setLevel(value ? MAX_LEVEL : 1);
      inventory.setElixirs(playing, value ? ELIXIR_LIMITS[player.class] : {});
      break;
    case 'immortal':
      player.isImmortal = value === 1;
      break;
    case 'give': {
      const item = ADMIN_ITEMS[value];
      if (item) inventory.give(playing, item);
      break;
    }
    case 'travel':
      if (!(value in LOCATION_NAMES)) return;
      go(value as Location);
      // Otherwise it could be where the player has once entered a dungeon.
      if (value === Location.outlands) move(player, playing.instance.startingPoint());
      break;
    case 'zone': {
      if (!ZONES[value]) return;
      if (playing.instance.location !== Location.outlands) go(Location.outlands);
      const spot = spotInZone(playing.instance, value);
      if (spot) move(player, spot);
      break;
    }
    case 'boss': {
      const to = value as Location;
      if (!isDungeon(to)) return;
      if (playing.instance.location !== to || !playing.instance.bossDoor) go(to);
      const door = playing.instance.bossDoor;
      if (door) move(player, door);
    }
  }
}
