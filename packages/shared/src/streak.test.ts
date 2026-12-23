import { expect, test } from 'vitest';
import { STREAK, streakBonus } from './streak.js';

test('the first kill of a streak gives nothing and each next one more, up to a limit', () => {
  const none = { speed: 1, fireRate: 1, xp: 1 };
  expect(streakBonus(0)).toEqual(none);
  expect(streakBonus(1)).toEqual(none);
  for (let kills = 2; kills <= STREAK.most; kills++)
    for (const name of ['speed', 'fireRate', 'xp'] as const)
      expect(streakBonus(kills)[name]).toBeGreaterThan(streakBonus(kills - 1)[name]);
  expect(streakBonus(500)).toEqual(streakBonus(STREAK.most));
});
