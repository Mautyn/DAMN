import { Location, portalAt, TELEPORT_TICKS, stride, wellAt, type Vector } from '@damn/shared';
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
  if (location !== Location.town) player.teleport ??= TELEPORT_TICKS;
}

/** Runs one tick of charging. At 0 the player is to be moved to town. */
export function chargeTeleport(player: Player) {
  if (player.teleport) player.teleport--;
}

/** Ends what was meant for the place the player has just left. */
export function clearActions(player: Player) {
  player.steps += player.queue.length;
  player.queue = [];
  player.shots = [];
  player.teleport = null;
  player.combat = 0;
  endEffects(player);
  endStreak(player.streak);
}
