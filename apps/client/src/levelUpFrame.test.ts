import { describe, expect, it } from 'vitest';
import { levelUpAt, LEVEL_UP_SECONDS } from './levelUpFrame.js';

const moments = Array.from({ length: 120 }, (_, i) => (i / 120) * LEVEL_UP_SECONDS);

describe('the celebration of a new level', () => {
  it('starts with a ring that grows and is soon gone', () => {
    const radii = moments.map((age) => levelUpAt(age).ring);
    const shown = radii.filter((radius) => radius !== null);
    expect(shown).toEqual([...shown].sort((a, b) => a - b));
    expect(radii[0]).not.toBeNull();
    expect(radii.at(-1)).toBeNull();
  });

  it('sends up every spark and lets all of them go out before the end', () => {
    const seen = new Set<number>();
    for (const age of moments) levelUpAt(age).sparks.forEach((spark, i) => spark && seen.add(i));
    expect(seen.size).toBe(levelUpAt(0).sparks.length);
    expect(levelUpAt(LEVEL_UP_SECONDS).sparks.every((spark) => !spark)).toBe(true);
  });
});
