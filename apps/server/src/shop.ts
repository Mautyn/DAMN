import {
  Location,
  isByChest,
  MAX_POTIONS,
  ownsDye,
  stallAt,
  WARES,
  whyNot,
  type Dye,
  type Shop,
} from '@damn/shared';
import { coinsOf } from './coins.js';
import type { Instance, Player } from './world.js';

/**
 * Spending coins. What a character buys and what it pays are both a part of its progress, which is
 * saved in one statement, so there is never one without the other.
 */

/** Everything the account of the player has bought once and for all. */
export const unlocksOf = ({ progress, otherUnlocks }: Player) => [
  ...progress.unlocks,
  ...otherUnlocks,
];

const isAt = (shop: Shop, { location, map }: Instance, player: Player) =>
  shop === 'chest'
    ? location === Location.vault && isByChest(map, player)
    : location === Location.town && stallAt(map, player) === shop;

/** Sells the ware with this place in `WARES`, if the player stands by the seller and can pay. */
export function buy(instance: Instance, player: Player, index: number) {
  const { progress } = player;
  const ware = WARES[index];
  if (!ware || !isAt(ware.shop, instance, player)) return;
  const potions = { health: progress.healthPotions, mana: progress.manaPotions };
  if (whyNot(ware, { coins: coinsOf(player), unlocks: unlocksOf(player), potions }, MAX_POTIONS))
    return;

  progress.coins -= ware.price;
  if (ware.shop === 'potions')
    progress[ware.potion === 'health' ? 'healthPotions' : 'manaPotions']++;
  else progress.unlocks = [...progress.unlocks, ware.id];
  player.mustSave = true;
}

/** Puts on a dye that the account owns, or with null the usual colours. Returns whether it did. */
export function wear(instance: Instance, player: Player, dye: Dye | null) {
  if (!isAt('dyes', instance, player)) return false;
  if (dye && !ownsDye(unlocksOf(player), dye)) return false;
  player.progress.dye = dye;
  player.mustSave = true;
  return true;
}
