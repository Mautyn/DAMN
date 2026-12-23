import { STREAK, streakBonus, type ServerMessage } from '@damn/shared';
import type { Player } from './world.js';

/** The kill streak of a player, whose rules are in `@damn/shared`. */
export interface Streak {
  kills: number;
  /** Ticks until it ends. */
  ticks: number;
  /** The kills that the client already knows about. */
  told: number;
}

export const noStreak = (): Streak => ({ kills: 0, ticks: 0, told: 0 });

/** The multipliers that a player has from its streak right now. */
export const streakOf = ({ streak }: Player) => streakBonus(streak.kills);

export function countKill({ streak }: Player) {
  streak.kills++;
  streak.ticks = STREAK.ticks;
}

/** Lets this many ticks pass without a kill. */
export function passStreak({ streak }: Player, ticks = 1) {
  if (streak.kills === 0) return;
  streak.ticks -= ticks;
  if (streak.ticks <= 0) endStreak(streak);
}

export function endStreak(streak: Streak) {
  streak.kills = 0;
  streak.ticks = 0;
}

/** What has changed since the last call. */
export function tellStreak({ streak }: Player): ServerMessage[] {
  const { kills, told } = streak;
  streak.told = kills;
  return kills === told ? [] : [{ t: 'streak', kills }];
}
