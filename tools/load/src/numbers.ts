/** The value that this part of the values does not exceed, 0 to 1. */
export function percentile(values: readonly number[], part: number) {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * part) - 1)] ?? NaN;
}

export const ms = (value: number) => `${value.toFixed(1)} ms`;

/** The cells of a table with the columns of `HEADER`. */
export const spread = (values: readonly number[]) =>
  [0.5, 0.95, 0.99, 1].map((part) => ms(percentile(values, part))).join(' | ');
export const HEADER = `| | Median | 95% | 99% | Longest |
|---|---|---|---|---|`;
