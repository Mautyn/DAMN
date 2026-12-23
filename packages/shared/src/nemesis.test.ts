import { expect, test } from 'vitest';
import { newProgress } from './character.js';
import {
  canBeNemesis,
  crownKiller,
  MAX_NEMESIS_KILLS,
  nemesisDamage,
  nemesisHp,
  rollNemesisName,
  takeRevenge,
} from './nemesis.js';
import { Kind } from './protocol.js';

const KILLER = { kind: Kind.ghoul, level: 4, x: 10, y: 20 };

test('every name can travel and fits above a monster', () => {
  for (let i = 0; i < 50; i++) expect(rollNemesisName()).toMatch(/^[A-Z][a-z]+ the [A-Z][a-z]+$/);
  expect(rollNemesisName(() => 0.999).length).toBeLessThanOrEqual(26);
});

test('the same killer remembers every kill, and another one takes its place', () => {
  const first = crownKiller(null, KILLER, false, { points: 12, luck: 10 });
  expect(first).toMatchObject({ ...KILLER, kills: 1, stake: { points: 12, luck: 10 } });
  const again = crownKiller(first, KILLER, true, { points: 8, luck: 10 });
  expect(again).toEqual({ ...first, kills: 2, stake: { points: 20, luck: 20 } });
  const other = { ...KILLER, kind: Kind.wolf };
  const next = crownKiller(again, other, false, { points: 5, luck: 0 });
  expect(next).toMatchObject({ kind: Kind.wolf, kills: 1, stake: { points: 5, luck: 0 } });
});

test('each kill makes it stronger, up to a limit', () => {
  expect(nemesisHp(1, 'regular')).toBe(4);
  expect(nemesisHp(1, 'elite')).toBe(2);
  expect(nemesisHp(2, 'elite')).toBeCloseTo(2.3);
  expect(nemesisDamage(2)).toBeGreaterThan(nemesisDamage(1));
  expect(nemesisHp(99, 'elite')).toBe(nemesisHp(MAX_NEMESIS_KILLS, 'elite'));
  expect(nemesisDamage(99)).toBe(nemesisDamage(MAX_NEMESIS_KILLS));
  expect((['regular', 'elite', 'miniboss', 'boss'] as const).map(canBeNemesis)).toEqual([
    true,
    true,
    false,
    false,
  ]);
});

test('revenge gives back what was lost, once, and luck never passes its limit', () => {
  const nemesis = crownKiller(null, KILLER, false, { points: 12, luck: 10 });
  const progress = { ...newProgress(), points: 100, luck: 95, nemesis };
  takeRevenge(progress);
  expect(progress).toMatchObject({ points: 112, luck: 100, nemesis: null });
  takeRevenge(progress);
  expect(progress.points).toBe(112);
});
