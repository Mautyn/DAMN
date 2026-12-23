import { expect, test } from 'vitest';
import { xpShare } from './formulas.js';
import { MAX_MONSTER_SPEED, MONSTERS } from './monster.js';
import { Kind } from './protocol.js';
import { CLASS_STATS } from './stats.js';
import { ZONES } from './zone.js';

const slowestPlayer = Math.min(...Object.values(CLASS_STATS).flatMap(({ speed }) => speed));

test('by default no monster is faster than the slowest class', () => {
  expect(MAX_MONSTER_SPEED).toBeLessThan(slowestPlayer);
});

test.each(Object.entries(MONSTERS))('the data of monster %s makes sense', (_kind, species) => {
  const { hp, speed, detection, giveUp, leash, distance, pattern, phases = [] } = species;
  expect(hp).toBeGreaterThan(0);
  expect(speed).toBeLessThan(slowestPlayer);
  expect(giveUp).toBeGreaterThan(detection);
  expect(leash).toBeGreaterThan(detection);
  expect(pattern.length > 0).toBe(species.rank !== 'runaway');
  // Each phase starts later than the one before.
  const starts = phases.map(({ below }) => below);
  expect(starts).toEqual([...new Set(starts)].toSorted((a, b) => b - a));
  for (const attack of [pattern, ...phases.map((phase) => phase.pattern)].flat()) {
    // It notices a player before it can attack, and its attacks reach where it stands.
    expect(attack.range).toBeLessThanOrEqual(detection);
    expect(attack.range).toBeGreaterThan(distance + 1);
    expect(attack.pause).toBeGreaterThan(0);
    expect(attack.hostile).toBe(true);
  }
});

test('every miniboss has phases, and each of them leaves pauses to breathe', () => {
  const minibosses = Object.values(MONSTERS).filter(({ rank }) => rank === 'miniboss');
  // One in the lairs of each zone and one in the wells that overflow.
  expect(minibosses).toHaveLength(ZONES.length + 1);
  for (const { phases = [] } of minibosses) {
    expect(phases.length).toBeGreaterThan(0);
    for (const { pattern } of phases)
      expect(Math.max(...pattern.map(({ pause }) => pause))).toBeGreaterThanOrEqual(0.8);
  }
});

test('every mighty monster is stronger than the regular one it resembles', () => {
  for (const [mighty, regular] of [
    [Kind['great-bies'], Kind.bies],
    [Kind['great-mora'], Kind.mora],
    [Kind['great-likho'], Kind.likho],
  ] as const) {
    expect(MONSTERS[mighty].hp).toBeGreaterThanOrEqual(1.5 * MONSTERS[regular].hp);
    expect(xpShare(MONSTERS[mighty])).toBeGreaterThan(xpShare(MONSTERS[regular]));
  }
});

test('every elite is worth clearly more XP than any leader of a group', () => {
  const shares = (rank: string) =>
    Object.values(MONSTERS)
      .filter((species) => species.rank === rank)
      .map(xpShare);
  expect(Math.min(...shares('elite'))).toBeGreaterThanOrEqual(Math.max(...shares('leader')) + 1);
});
