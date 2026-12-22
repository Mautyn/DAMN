import { expect, test } from 'vitest';
import { formatChange, formatLuck } from './format.js';

test.each([
  [48, 42, '+6', 'better'],
  [1.5, 1.6, '-0.1', 'worse'],
  [9, 9, '+0', 'same'],
  [0.3, 0.1 + 0.2, '+0', 'same'],
])('compares %d with the equipped %d', (value, equipped, text, kind) => {
  expect(formatChange(value, equipped)).toEqual({ text, kind });
});

test('luck is a multiplier', () => {
  expect([100, 95, 50, 5].map(formatLuck)).toEqual(['1.0', '0.95', '0.5', '0.05']);
});
