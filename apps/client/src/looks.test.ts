import { Look, MONSTERS, WEAPONS } from '@damn/shared';
import { expect, test } from 'vitest';
import { LOOKS } from './looks.js';

const isThreat = (look: Look) => LOOKS[look].name.startsWith('monster-projectiles/');

test('only monsters shoot the projectiles that look like threats', () => {
  for (const { pattern, phases = [] } of Object.values(MONSTERS))
    for (const { look } of [pattern, ...phases.map((phase) => phase.pattern)].flat())
      expect(isThreat(look), LOOKS[look].name).toBe(true);
  for (const { look } of Object.values(WEAPONS)) expect(isThreat(look)).toBe(false);
});

test('every look has its own picture, and threats leave no trail that could hide others', () => {
  const looks = Object.values(Look);
  expect(new Set(looks.map((look) => LOOKS[look].name)).size).toBe(looks.length);
  for (const look of looks.filter(isThreat)) expect(LOOKS[look].trail).toBeUndefined();
});
