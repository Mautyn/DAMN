import {
  ARRIVAL_TICKS,
  FOLLOW_PAUSE_TICKS,
  Location,
  portalAt,
  stride,
  TELEPORT_TICKS,
  wellAt,
  type ServerMessage,
  type Vector,
} from '@damn/shared';
import { speedOf } from './combat.js';
import { endEffects } from './effects.js';
import { endStreak } from './streak.js';
import type { Instance, Player, Portal } from './world.js';

/** A way to another place. */
export interface Passage {
  to: Location;
  /** The portal it leads through, unless it is a well of the map. */
  portal?: Portal;
}

/** Where the steps sent so far lead, because that is where the player sees the character. */
export function whereabouts({ map }: Instance, player: Player): Vector {
  const speed = speedOf(player);
  const { x, y } = player;
  return player.queue.reduce<Vector>((from, step) => stride(map, from, step, speed), { x, y });
}

/** The open portal or the well next to the player, or null without one. */
export function passageNear(instance: Instance, player: Player): Passage | null {
  const { map, location, portals } = instance;
  const position = whereabouts(instance, player);
  const portal = portalAt(portals, position);
  if (portal) return { to: portal.to, portal };
  const to = wellAt(map, location, position);
  return to === null ? null : { to };
}

/** Starts charging the teleport to town, unless it is charging already. */
export function startTeleport({ location }: Instance, player: Player) {
  if (location === Location.town || (player.teleport !== null && !player.follows)) return;
  player.teleport = TELEPORT_TICKS;
  player.follows = null;
}

/** Whether a player can teleport to this one: only on the open map, where nothing is locked. */
const canReach = ({ location, players }: Instance, target: Player) =>
  location === Location.outlands && players.has(target) && !target.isDead;

/** Starts charging the teleport to another player here, unless something forbids it. */
export function startFollowing(instance: Instance, player: Player, id: number) {
  const target = [...instance.players].find((other) => other.id === id);
  if (!target || target === player || !canReach(instance, target)) return;
  if (player.combat > 0 || player.followPause > 0) return;
  if (player.teleport !== null && player.follows === target) return;
  player.teleport = TELEPORT_TICKS;
  player.follows = target;
}

/**
 * Takes a player whose teleport has charged to the one it leads to, wherever that one is by now. A
 * fight stops it, and so does the end of the other one's stay here.
 */
export function follow(instance: Instance, player: Player) {
  const { follows: target, teleport } = player;
  if (!target || teleport === null) return;
  if (player.combat > 0 || !canReach(instance, target)) {
    player.teleport = null;
    return;
  }
  if (teleport > 0) return;
  player.teleport = null;
  player.follows = null;
  player.followPause = FOLLOW_PAUSE_TICKS;
  player.arrival = ARRIVAL_TICKS;
  Object.assign(player, { x: target.x, y: target.y });
}

/** What a player may know about the others on the open map, or null elsewhere. */
export function whereaboutsOf(
  { location, players }: Instance,
  player: Player,
): Extract<ServerMessage, { t: 'whereabouts' }> | null {
  if (location !== Location.outlands) return null;
  return {
    t: 'whereabouts',
    players: [...players]
      .filter((other) => other !== player && !other.isDead)
      .map(({ id, x, y, progress }) => ({ id, x, y, level: progress.level })),
    pause: player.followPause,
    isFighting: player.combat > 0,
  };
}

/** Runs one tick of charging. At 0 the player is to be moved. */
export function chargeTeleport(player: Player) {
  if (player.teleport) player.teleport--;
}

/** Ends what was meant for the place the player has just left. */
export function clearActions(player: Player) {
  player.steps += player.queue.length;
  player.queue = [];
  player.shots = [];
  player.teleport = null;
  player.follows = null;
  player.arrival = 0;
  player.combat = 0;
  endEffects(player);
  endStreak(player.streak);
}
