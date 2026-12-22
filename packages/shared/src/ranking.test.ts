import { expect, test } from 'vitest';
import { ITEMS, type Equipment } from './item.js';
import { monsterPoints, pointsBonus } from './ranking.js';

test('points grow with the level and the rank of the monster', () => {
  expect(monsterPoints(4, 'regular')).toBe(8);
  expect(monsterPoints(4, 'minion')).toBeCloseTo(3.2);
  expect(monsterPoints(4, 'leader')).toBe(24);
  expect(monsterPoints(4, 'elite')).toBe(40);
  expect(monsterPoints(4, 'miniboss')).toBe(80);
  expect(monsterPoints(4, 'boss')).toBe(400);
});

test('equipped items add to points by their tier and rarity', () => {
  expect(pointsBonus({})).toBe(0);
  const items = [...ITEMS.values()];
  const wear = (rarity: string, tier: number): Equipment =>
    Object.fromEntries(
      items
        .filter((item) => item.rarity === rarity && item.tier === tier)
        .map((item) => [item.kind, item]),
    );
  expect(pointsBonus(wear('basic', 5))).toBeCloseTo(4 * 0.02);
  expect(pointsBonus(wear('rare', 5))).toBeCloseTo(4 * 0.07);
});

test('the bonus of the best equipment is 64%', () => {
  const best = [...ITEMS.values()].find((item) => item.rarity === 'collector');
  if (!best) throw new Error('There are no collector items');
  const item = { ...best, tier: 15 };
  expect(pointsBonus({ weapon: item, classItem: item, armour: item, ring: item })).toBeCloseTo(
    0.64,
  );
});
