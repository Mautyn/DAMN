import type { ClassId } from './character.js';
import { ITEM_KINDS, type Equipment, type Rarity } from './item.js';
import type { MonsterRank } from './monster.js';

/** Ranking points and the board, see docs/GDD.md. */

/** How many times the points of a regular monster of the same level one of this rank gives. */
const POINT_SHARES: Record<MonsterRank, number> = {
  regular: 1,
  leader: 3,
  mighty: 2,
  minion: 0.4,
  elite: 5,
  miniboss: 10,
  boss: 50,
  runaway: 3,
};

/** Added for each equipped item: per tier, and for how rare it is. */
const TIER_BONUS = 0.004;
const RARITY_BONUS: Record<Rarity, number> = { basic: 0, rare: 0.05, collector: 0.1 };

/** The part that the equipped items add to the points of a kill. */
export const pointsBonus = (equipment: Equipment) =>
  ITEM_KINDS.reduce((bonus, kind) => {
    const item = equipment[kind];
    return item ? bonus + TIER_BONUS * item.tier + RARITY_BONUS[item.rarity] : bonus;
  }, 0);

/** What a monster is worth before the bonus and before the penalty for being far too weak. */
export const monsterPoints = (level: number, rank: MonsterRank) =>
  level ** 1.5 * POINT_SHARES[rank];

/** How many characters the board lists. */
export const RANKING_SIZE = 20;

export interface RankingEntry {
  /** The position on the board, from 1. */
  rank: number;
  /** Of the character. */
  id: number;
  name: string;
  class: ClassId;
  level: number;
  points: number;
}

export interface Ranking {
  /** The best characters that have any points, in order. */
  top: RankingEntry[];
  /** Every character of the player who asks, wherever it is on the board. */
  own: RankingEntry[];
}
