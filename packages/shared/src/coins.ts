import type { MonsterRank } from './monster.js';

/**
 * Where coins come from, see docs/GDD.md. All of it is meant to be tuned: what kills give is here,
 * what missions give in `QUEST_REWARDS`, and what things cost in `WARES`.
 */

interface Purse {
  /** How often there is anything in it. */
  chance: number;
  /** How many coins on level 0, see `coinsAt`. */
  coins: number;
}

export const COINS: Record<MonsterRank, Purse> = {
  regular: { chance: 0.25, coins: 3 },
  minion: { chance: 0.1, coins: 2 },
  mighty: { chance: 0.5, coins: 4 },
  leader: { chance: 1, coins: 6 },
  elite: { chance: 1, coins: 10 },
  miniboss: { chance: 1, coins: 40 },
  boss: { chance: 1, coins: 100 },
  /** Pays from his sack instead, see `loot.ts` of the server. */
  runaway: { chance: 0, coins: 0 },
};

/** A reward of this many coins on this level of a monster or a character: twice as much on 10. */
export const coinsAt = (level: number, coins: number) => Math.round(coins * (1 + level / 10));

/** Rolls the coins of one player for a kill. `share` is what is left of the reward, 0 to 1. */
export function rollCoins(
  { rank, level }: { rank: MonsterRank; level: number },
  share: number,
  random: () => number = Math.random,
) {
  const { chance, coins } = COINS[rank];
  return random() < chance ? coinsAt(level, coins * share) : 0;
}
