import { expect, test } from 'vitest';
import { layOutLogin } from './loginLayout.js';

const BIES = { width: 144, height: 144, bottom: 234 };

test.each([
  [320, 200],
  [365, 205],
  [384, 216],
  [426, 240],
  [480, 270],
  [731, 205],
  [390, 844],
])('the login scene fits beside the form on %i × %i', (width, height) => {
  const { free, centre, down, moon, heroes } = layOutLogin(width, height);
  // A few pixels of the hands may be cut off on the narrowest screen.
  expect(centre - BIES.width / 2).toBeGreaterThanOrEqual(-3);
  expect(centre + BIES.width / 2).toBeLessThanOrEqual(free + 3);
  expect(BIES.bottom + down - BIES.height).toBeGreaterThanOrEqual(20);
  expect(moon).toBeGreaterThan(50);
  for (const distance of heroes) {
    expect(centre - distance).toBeGreaterThanOrEqual(12);
    expect(centre + distance).toBeLessThanOrEqual(free - 11);
  }
});

test('all four heroes stand by the well on a Full HD screen', () => {
  expect(layOutLogin(384, 216).heroes).toHaveLength(2);
});
