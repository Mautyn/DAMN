import { TICKS_PER_SECOND } from '@damn/shared';
import type { EffectName } from './effects.js';

/** What the health of the player sounds like. */

/** From these parts of the full HP on, a loss is worse. */
const LOSSES = { usual: 0.04, heavy: 0.12 };
/** Losses within this many ticks count together, so that a hail of small ones is not a scratch. */
const TOGETHER = 5;

/** Finds out how badly a loss of HP hurts. */
export function createPainMeter() {
  let recent: { tick: number; share: number }[] = [];
  return {
    /** `share` is the part of the full HP that is gone since the last tick. */
    feel(tick: number, share: number): EffectName {
      recent = recent.filter((loss) => tick - loss.tick < TOGETHER);
      recent.push({ tick, share });
      const total = recent.reduce((sum, loss) => sum + loss.share, 0);
      if (total < LOSSES.usual) return 'hurt-light';
      // It has been heard now, so what follows counts anew.
      recent = [];
      return total < LOSSES.heavy ? 'hurt' : 'hurt-heavy';
    },
    reset() {
      recent = [];
    },
  };
}

/** The heart is heard below the first share of the full HP, and until the second. */
const LOW = { from: 0.3, until: 0.35 };
/** Seconds from one beat to the next, at the start and when hardly any health is left. */
const BEATS = { slow: 1, quick: 0.5, quickest: 0.1 };
/** After this many seconds it is quieter, because by then the player knows. */
const FADING = { after: 8, volume: 0.5 };

/** Beats faster the less health is left. */
export function createPulse() {
  /** The tick at which health got low, and that of the next beat. */
  let low: { since: number; next: number } | null = null;
  return {
    isLow: () => low !== null,
    /** Call it once per tick with the part of the HP that is left. Returns how loud a beat is now. */
    next(tick: number, health: number): number | null {
      if (health <= 0 || health >= (low ? LOW.until : LOW.from)) {
        low = null;
        return null;
      }
      low ??= { since: tick, next: tick };
      if (tick < low.next) return null;
      const { slow, quick, quickest } = BEATS;
      const part = Math.max(0, Math.min(1, (health - quickest) / (LOW.from - quickest)));
      low.next = tick + Math.round((quick + (slow - quick) * part) * TICKS_PER_SECOND);
      const isOld = tick - low.since >= FADING.after * TICKS_PER_SECOND;
      return isOld ? FADING.volume : 1;
    },
    reset() {
      low = null;
    },
  };
}
