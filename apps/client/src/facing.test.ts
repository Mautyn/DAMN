import { expect, test } from 'vitest';
import { facingOf, mirrorOf, turn } from './facing.js';

const wolf = facingOf('wolf');

test('a monster looks where it walks', () => {
  const left = turn(wolf, null, -2, 1);
  expect(mirrorOf('wolf', left)).toBe(-1);
  expect(mirrorOf('wolf', turn(left, null, 2, 2))).toBe(1);
});

test('the treasurer is drawn the other way round', () => {
  const treasurer = facingOf('treasurer');
  expect(mirrorOf('treasurer', turn(treasurer, null, -2, 1))).toBe(1);
  expect(mirrorOf('treasurer', turn(treasurer, null, 2, 1))).toBe(-1);
});

test('a target counts more than the way it walks', () => {
  expect(turn(wolf, -3, 2, 1).side).toBe('left');
  expect(turn(wolf, 3, -2, 1).side).toBe('right');
});

test('nobody turns while standing or walking up and down', () => {
  const left = turn(wolf, null, -2, 1);
  for (const speed of [0, 0.1, -0.1]) {
    expect(turn(left, null, speed, 5).side).toBe('left');
    expect(turn(wolf, null, speed, 5).side).toBe('right');
  }
});

test('nobody turns twice within a moment', () => {
  const left = turn(wolf, null, -2, 1);
  expect(turn(left, null, 2, 1.1)).toBe(left);
  expect(turn(left, null, 2, 1.25).side).toBe('right');
});
