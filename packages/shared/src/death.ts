import type { Progress } from './character.js';

/** What death costs and how luck comes back, see docs/GDD.md. Luck is in whole percent. */

export const MAX_LUCK = 100;
/** Luck never drops below this, so no chance ever falls to nothing. */
export const MIN_LUCK = 50;
export const LUCK_PER_DEATH = 10;
export const LUCK_PER_BOSS = 5;
/** The part of the ranking points that a death takes. */
export const POINTS_PER_DEATH = 0.1;

export type Losses = Pick<Progress, 'points' | 'luck'>;

/** Takes the price of a death and returns how much that was. */
export function payForDeath(progress: Progress): Losses {
  const { points, luck } = progress;
  progress.points = points * (1 - POINTS_PER_DEATH);
  progress.luck = Math.max(MIN_LUCK, luck - LUCK_PER_DEATH);
  return { points: points - progress.points, luck: luck - progress.luck };
}

/** Gives back some luck for a defeated boss. */
export function regainLuck(progress: Progress) {
  progress.luck = Math.min(MAX_LUCK, progress.luck + LUCK_PER_BOSS);
}
