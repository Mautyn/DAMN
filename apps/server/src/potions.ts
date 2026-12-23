import {
  CURSED_SHARE,
  MAX_POTIONS,
  POTION_PAUSE,
  POTIONS,
  toTicks,
  type PotionKind,
} from '@damn/shared';
import { playerStats } from './combat.js';
import type { Player } from './world.js';

/** What players do with the potions of `@damn/shared`. */

const COUNTS = { health: 'healthPotions', mana: 'manaPotions' } as const;
/** How close a player has to walk to a potion on the ground, in tiles. */
const REACH = 1;

/** Drinks a potion, unless there is none, it is too early or it would change nothing. */
export function drink(player: Player, kind: PotionKind) {
  const { progress } = player;
  const { hp, mana } = playerStats(player);
  const isFull = kind === 'health' ? player.hp >= hp : player.mana >= mana;
  if (player.isDead || isFull || player.potionPause > 0 || progress[COUNTS[kind]] <= 0) return;
  progress[COUNTS[kind]]--;
  player.potionPause = toTicks(POTION_PAUSE);
  const share = POTIONS[kind].share * (player.curses.includes('thirst') ? CURSED_SHARE : 1);
  if (kind === 'health') player.hp = Math.min(hp, player.hp + hp * share);
  else player.mana = Math.min(mana, player.mana + mana * share);
}

/** Picks up the potions the player walks over. Those that do not fit stay on the ground. */
export function collectPotions(player: Player) {
  const { progress, x, y } = player;
  const taken = player.drops.filter((drop) => {
    if (drop.item.kind !== 'potion' || Math.hypot(drop.x - x, drop.y - y) > REACH) return false;
    const count = COUNTS[drop.item.restores];
    if (progress[count] >= MAX_POTIONS) return false;
    progress[count]++;
    return true;
  });
  if (taken.length > 0) player.drops = player.drops.filter((drop) => !taken.includes(drop));
}
