import { AFFLICTION_DATA, AFFLICTIONS, toTicks, type Affliction } from '@damn/shared';
import { playerStats, wither } from './combat.js';
import type { Monster } from './monsters.js';
import type { Player } from './world.js';

/** What projectiles of bosses do to players for a while, see `AFFLICTION_DATA`. */

interface State {
  /** Ticks until it ends. Below zero it is over and the player still cannot get it again. */
  left: number;
  /** Whose projectile it was. */
  by: Monster;
}
export type Afflictions = Partial<Record<Affliction, State>>;

/** Gives a player an affliction, or makes the one it has last as long as a new one. */
export function afflict(player: Player, id: Affliction, by: Monster) {
  if (player.isDead) return;
  const { seconds, mana, immunity } = AFFLICTION_DATA[id];
  const before = player.afflictions[id];
  // One that holds a player cannot be made longer, or nobody would ever get out of it.
  if (before && (before.left <= 0 || immunity > 0)) return;
  player.afflictions = { ...player.afflictions, [id]: { left: toTicks(seconds), by } };
  if (mana) player.mana = Math.max(0, player.mana - mana * playerStats(player).mana);
}

/** The afflictions at work, in a fixed order. */
export const afflictionsOf = ({ afflictions }: Player) =>
  AFFLICTIONS.filter((id) => (afflictions[id]?.left ?? 0) > 0);

/** The multiplier of the speed of this player. Below zero it walks the other way. */
export const afflictedSpeed = (player: Player) =>
  afflictionsOf(player).reduce((speed, id) => speed * (AFFLICTION_DATA[id].speed ?? 1), 1);

/** Ends whatever this monster has done to the player. */
export function forgive(player: Player, monster: Monster) {
  for (const id of AFFLICTIONS)
    if (player.afflictions[id]?.by === monster)
      player.afflictions = { ...player.afflictions, [id]: undefined };
}

/** Runs one tick of them. Returns the monster that this has killed the player for, if any. */
export function suffer(player: Player): Monster | null {
  let killer: Monster | null = null;
  for (const id of AFFLICTIONS) {
    const state = player.afflictions[id];
    if (!state) continue;
    const { damage, immunity } = AFFLICTION_DATA[id];
    if (state.left > 0 && damage && wither(player, damage)) killer = state.by;
    const left = state.left - 1;
    player.afflictions = {
      ...player.afflictions,
      [id]: left > -toTicks(immunity) ? { ...state, left } : undefined,
    };
  }
  return killer;
}
