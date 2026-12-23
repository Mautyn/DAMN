/** How long the XP of a kill stays above the character. */
export const XP_GAIN_SECONDS = 1.1;
/** How long it fades at the end. */
const FADE_SECONDS = 0.3;
/** How high above the feet the top of the words starts, and how far they rise, in art pixels. */
const FROM = 27;
const RISE = 6;
const RISE_SECONDS = 0.4;
/** Between two of them in the column. */
const LINE = 9;
/** Above the words of a new level, which come at the same moment. */
const ABOVE_LEVEL_UP = 47;

/**
 * How high above the feet the tops of the words are, in art pixels, and how visible they are.
 * `ages` are the seconds since each kill, from the oldest. A newer one pushes the older ones up.
 */
export function xpGainsAt(ages: readonly number[], isLevelUp: boolean) {
  const lines: { height: number; alpha: number }[] = [];
  let lowest = isLevelUp ? ABOVE_LEVEL_UP : 0;
  for (const age of ages.toReversed()) {
    const risen = FROM + Math.round(RISE * Math.min(1, age / RISE_SECONDS));
    const height = Math.max(risen, lowest);
    lowest = height + LINE;
    lines.unshift({ height, alpha: Math.min(1, (XP_GAIN_SECONDS - age) / FADE_SECONDS) });
  }
  return lines;
}
