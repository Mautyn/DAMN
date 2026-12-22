import { CLASSES } from '@damn/shared';
import { expect, test } from 'vitest';
import { ratingsOf } from './classRatings.js';

test('in every quality some class has 5, some has 1 and none is outside', () => {
  const all = CLASSES.map(({ id }) => ratingsOf(id));
  for (const i of [0, 1, 2, 3, 4]) {
    const values = all.map((ratings) => ratings[i]?.value ?? NaN);
    expect(Math.max(...values)).toBe(5);
    expect(Math.min(...values)).toBe(1);
    expect(values.every(Number.isInteger)).toBe(true);
  }
});
