import { expect, test } from 'vitest';
import { newProgress } from './character.js';
import { MAX_LUCK, MIN_LUCK, payForDeath, regainLuck } from './death.js';

test('a death takes a tenth of the points and 0.1 of luck, and nothing else', () => {
  const progress = { ...newProgress(), level: 12, xp: 345, points: 200 };
  expect(payForDeath(progress)).toEqual({ points: 20, luck: 10 });
  expect(progress).toEqual({ ...newProgress(), level: 12, xp: 345, points: 180, luck: 90 });
});

test('luck never drops below 0.5, however many deaths', () => {
  const progress = { ...newProgress(), points: 100 };
  for (let i = 0; i < 1000; i++) {
    payForDeath(progress);
    expect(progress.luck).toBeGreaterThanOrEqual(MIN_LUCK);
    expect(progress.points).toBeGreaterThanOrEqual(0);
  }
  expect(progress.luck).toBe(50);
  expect(payForDeath(progress).luck).toBe(0);
  // Only what is left above the limit is lost.
  expect(payForDeath({ ...progress, luck: 55 }).luck).toBe(5);
});

test('a boss gives back 0.05 of luck, up to 1', () => {
  const progress = { ...newProgress(), luck: 90 };
  regainLuck(progress);
  expect(progress.luck).toBe(95);
  for (let i = 0; i < 3; i++) regainLuck(progress);
  expect(progress.luck).toBe(MAX_LUCK);
});
