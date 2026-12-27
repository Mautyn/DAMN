import { Location, ZONES, type Group } from '@damn/shared';
import { expect, test } from 'vitest';
import { againstBoss, againstDepth, againstGroup, againstLair, againstWell } from './battles.js';

const groups = ZONES.flatMap(({ group }): Group[] => (group ? [group] : []));

test('the same battles always end the same way', () => {
  const run = () => againstLair('archer', 'Meadows', 3);
  expect(run()).toEqual(run());
});

test('a Warrior can beat the strongest group alone', () => {
  expect(againstGroup('warrior', groups.at(-1) as Group, 39, 10).won).toBeGreaterThanOrEqual(0.7);
});

test.each([
  ['mage', 'Deepwood'],
  ['shade', 'Blacklands'],
  ['herbalist', 'Blacklands'],
] as const)(
  '%s can clear a lair of the %s alone',
  (id, zone) => {
    expect(againstLair(id, zone, 10).won).toBeGreaterThanOrEqual(0.5);
  },
  30_000,
);

test.each([
  ['welldigger', 'Deepwood'],
  ['warrior', 'Blacklands'],
] as const)(
  '%s can close a well in the %s alone',
  (id, zone) => {
    expect(againstWell([id], zone, 5).won).toBeGreaterThanOrEqual(0.6);
  },
  30_000,
);

test('an average party beats the last boss, and an average Warrior alone cannot count on it', () => {
  const party = againstBoss(['warrior', 'archer', 'mage', 'herbalist'], Location.bottom, 3);
  expect(party.won).toBeGreaterThanOrEqual(0.6);
  expect(againstBoss(['warrior'], Location.bottom, 8).won).toBeLessThan(0.7);
}, 30_000);

test('better gear gets a player deeper below the Blacklands', () => {
  expect(againstDepth(['warrior'], 1, 10).won).toBeGreaterThanOrEqual(0.4);
  expect(againstDepth(['warrior'], 5, 10).won).toBeLessThan(0.3);
  expect(againstDepth(['welldigger'], 5, 20, 'collector').won).toBeGreaterThanOrEqual(0.5);
}, 60_000);
