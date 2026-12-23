import { TICKS_PER_SECOND } from './movement.js';

/**
 * A kill streak, see docs/GDD.md. Whoever kills one monster after another gets faster and learns
 * more, until too much time passes without a kill.
 */
export const STREAK = {
  /** How long it lasts after the last kill, in ticks. */
  ticks: 6 * TICKS_PER_SECOND,
  /** Kills beyond this many still count, but add nothing more. */
  most: 10,
  /** What each kill after the first adds to the stats and to the XP. */
  speed: 0.02,
  fireRate: 0.03,
  xp: 0.03,
};

/** The multipliers that a streak of this many kills gives. */
export function streakBonus(kills: number) {
  const steps = Math.max(0, Math.min(STREAK.most, kills) - 1);
  return {
    speed: 1 + STREAK.speed * steps,
    fireRate: 1 + STREAK.fireRate * steps,
    xp: 1 + STREAK.xp * steps,
  };
}
