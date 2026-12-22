import { Location, portalAt, TELEPORT_TICKS, walk } from '@damn/shared';
import { speedOf } from './combat.js';
import { endEffects } from './effects.js';
import type { Instance, Player } from './world.js';

/**
 * Where the well next to the player leads, or null without one. Counts from where the steps sent
 * so far lead, because that is where the player sees the character.
 */
export function portalNear({ map, location }: Instance, player: Player): Location | null {
  const speed = speedOf(player);
  const position = player.queue.reduce((from, step) => walk(map, from, step, speed), {
    x: player.x,
    y: player.y,
  });
  return portalAt(map, location, position);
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
  endEffects(player);
}
