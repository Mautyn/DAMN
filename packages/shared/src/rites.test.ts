import { expect, test } from 'vitest';
import { MONSTERS } from './monster.js';
import { WALL_WARNING } from './rite.js';
import { RITES, riteOf } from './rites.js';
import type { MonsterKind } from './monster.js';

const KINDS = Object.keys(MONSTERS).map(Number) as MonsterKind[];
const ALL = Object.values(RITES).flat();

test('a boss has a rite for each of its phases, and nobody else has any', () => {
  for (const kind of KINDS) {
    const { rank, phases = [] } = MONSTERS[kind];
    const count = phases.filter((_, phase) => riteOf(kind, phase)).length;
    expect(count, `rites of ${kind}`).toBe(rank === 'boss' ? phases.length : 0);
  }
});

test('no two rites have the same name, and all names fit above a boss', () => {
  expect(new Set(ALL.map(({ name }) => name)).size).toBe(ALL.length);
  for (const { name } of ALL) expect(name.length).toBeLessThanOrEqual(28);
});

test.each(ALL.map((rite) => [rite.name, rite] as const))('%s is fair', (_, { casts, seconds }) => {
  expect(seconds).toBeLessThanOrEqual(20);
  for (const cast of casts) {
    expect(cast.at).toBeGreaterThanOrEqual(0);
    // Everything that is announced also comes.
    const warning = cast.t === 'curtain' ? WALL_WARNING : 'warning' in cast ? cast.warning : 0;
    expect(cast.at + warning).toBeLessThan(seconds);
    // Enough to see it and to walk away.
    if ('warning' in cast) expect(warning).toBeGreaterThanOrEqual(0.7);
    if (cast.t === 'curtain') expect(cast.gaps.length * cast.width).toBeGreaterThanOrEqual(2);
    if (cast.t === 'noose') expect(cast.hole).toBeGreaterThanOrEqual(1);
  }
});
