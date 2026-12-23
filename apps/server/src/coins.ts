import type { Player } from './world.js';

/**
 * Gives a player coins, a whole number of them. They are saved in the same statement as the rest of
 * the progress, so what they are a reward for cannot be saved without them. Set `player.mustSave`
 * when that must not wait for the next autosave.
 */
export function grantCoins({ progress }: Player, amount: number) {
  progress.coins += amount;
}

/** All coins of the player's account. */
export const coinsOf = ({ progress, otherCoins }: Player) => progress.coins + otherCoins;
