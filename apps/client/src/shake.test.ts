import { expect, test } from 'vitest';
import { shakeOffset } from './shake.js';

test('the screen shakes by whole pixels for a moment after a hit', () => {
  expect(shakeOffset(0)).toEqual({ x: 3, y: 0 });
  const { x, y } = shakeOffset(0.05);
  expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
  expect(shakeOffset(0.2)).toEqual({ x: 0, y: 0 });
  expect(shakeOffset(Infinity)).toEqual({ x: 0, y: 0 });
});
