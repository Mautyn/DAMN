import { expect, test } from 'vitest';
import { MAX_MONSTER_SPEED, MONSTERS } from './monster.js';
import { CLASS_SPEED, PLAYER_SPEED } from './movement.js';

const slowestPlayer = Math.min(PLAYER_SPEED, ...Object.values(CLASS_SPEED));

test('by default no monster is faster than the slowest class', () => {
  expect(MAX_MONSTER_SPEED).toBeLessThan(slowestPlayer);
});

test.each(Object.entries(MONSTERS))('the data of monster %s makes sense', (_kind, species) => {
  const { hp, speed, detection, giveUp, leash, distance, pattern } = species;
  expect(hp).toBeGreaterThan(0);
  expect(speed).toBeLessThan(slowestPlayer);
  expect(giveUp).toBeGreaterThan(detection);
  expect(leash).toBeGreaterThan(detection);
  expect(pattern).not.toHaveLength(0);
  for (const attack of pattern) {
    // It notices a player before it can attack, and its attacks reach where it stands.
    expect(attack.range).toBeLessThanOrEqual(detection);
    expect(attack.range).toBeGreaterThan(distance + 1);
    expect(attack.pause).toBeGreaterThan(0);
    expect(attack.hostile).toBe(true);
  }
});
