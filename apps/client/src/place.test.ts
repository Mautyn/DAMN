import { ZONES } from '@damn/shared';
import { expect, test } from 'vitest';
import { levelsAt } from './place.js';

test('short names leave room for Lv next to the levels', () => {
  expect(levelsAt(0)).toBe('Lv 1');
  expect(levelsAt(200)).toMatch(/^Lv \d+–\d+$/);
});

test('every zone fits on one line with its levels', () => {
  // The font is about 4.5 pixels wide per letter and the panel 81.
  for (const { name, from } of ZONES)
    for (let distance = from; distance < from + 60; distance += 5)
      expect(name.length + levelsAt(distance).length).toBeLessThanOrEqual(16);
});
