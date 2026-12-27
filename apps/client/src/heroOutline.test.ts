import { expect, test } from 'vitest';
import { hiddenPart, rimOf, type Shape } from './heroOutline.js';

/** A shape from rows of text, where `#` is a part of it. */
const shape = (...rows: string[]): Shape => ({
  width: rows[0]?.length ?? 0,
  height: rows.length,
  solid: rows.flatMap((row) => [...row].map((c) => c === '#')),
});

test('the rim goes around a shape and never over it', () => {
  expect(rimOf(shape('##', '#.'))).toEqual(shape('.##.', '#..#', '#.#.', '.#..'));
});

const hero = shape('##.', '###');

test('only what is behind something shows as a silhouette', () => {
  const trunk = shape('#', '#', '#');
  expect(hiddenPart(hero, false, [{ shape: trunk, x: 1, y: -1 }])).toEqual(shape('.#.', '.#.'));
  expect(hiddenPart(hero, false, [])).toEqual(shape('...', '...'));
});

test('a mirrored hero has a mirrored silhouette', () => {
  const wall = shape('###', '###');
  expect(hiddenPart(hero, true, [{ shape: wall, x: 0, y: 0 }])).toEqual(shape('.##', '###'));
});

test('the holes of a cover hide nothing', () => {
  const leaves = shape('#.#', '.#.');
  expect(hiddenPart(hero, false, [{ shape: leaves, x: 0, y: 0 }])).toEqual(shape('#..', '.#.'));
});
