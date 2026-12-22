/** How a value differs from the one of the equipped item. More is always better. */
export function formatChange(value: number, equipped: number) {
  // Hides floating-point noise such as 1.5 - 1.6 = -0.10000000000000009.
  const change = Number((value - equipped).toFixed(2));
  return {
    text: change < 0 ? String(change) : `+${change}`,
    kind: change > 0 ? 'better' : change < 0 ? 'worse' : 'same',
  } as const;
}

/** Points are kept with fractions, but players see only whole ones: 12,480. */
export const formatPoints = (points: number) => Math.floor(points).toLocaleString('en');

/** Luck comes in whole percent and is shown as a multiplier, such as 1.0 or 0.95. */
export const formatLuck = (percent: number) => (percent / 100).toFixed(percent % 10 === 0 ? 1 : 2);
