import { Kind } from '@damn/shared';
import { expect, test } from 'vitest';
import { describeLosses, describeNemesis, monsterName } from './deathScreen.js';

test('monsters are called by their names', () => {
  expect(monsterName(Kind.drowner)).toBe('Drowner');
  expect(monsterName(Kind['noon-witch'])).toBe('Noon witch');
  expect(monsterName(Kind['drowner-king'])).toBe('Drowner King');
});

test('only what was lost is listed, in the numbers the player knows', () => {
  const list = (points: number, luck: number, left: { points: number; luck: number }) =>
    describeLosses({ lost: { points, luck }, left });
  expect(list(12.5, 10, { points: 112.5, luck: 90 })).toEqual([
    { label: 'Points', left: '112', lost: '-13' },
    { label: 'Luck', left: '0.9', lost: '-0.1' },
  ]);
  expect(list(0, 5, { points: 0, luck: 50 })).toEqual([
    { label: 'Luck', left: '0.5', lost: '-0.05' },
  ]);
  expect(list(0, 0, { points: 0, luck: 50 })).toEqual([]);
});

test('the killer that waits for revenge introduces itself once and counts its kills later', () => {
  const name = 'Gorzyn the Grim';
  expect(describeNemesis({ name, kills: 1 })).toContain('It is Gorzyn the Grim now');
  expect(describeNemesis({ name, kills: 3 })).toContain('Gorzyn the Grim has killed you 3 times');
});
