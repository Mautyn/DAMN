import { Kind } from '@damn/shared';
import { expect, test } from 'vitest';
import { duel, onPaper } from './duels.js';

test('the same fights always end the same way', () => {
  const run = () => duel('archer', Kind.wolf, 6, { fights: 5 });
  expect(run()).toEqual(run());
});

test.each([
  ['warrior', Kind.leshy, 8],
  ['welldigger', Kind.leshy, 8],
  ['welldigger', Kind['noon-witch'], 17],
  ['shade', Kind['noon-witch'], 17],
  ['warrior', Kind.mora, 20],
  ['welldigger', Kind.mora, 20],
  ['shade', Kind.mora, 20],
] as const)('%s can kill monster %i, which keeps its distance, on level %i', (id, kind, level) => {
  expect(duel(id, kind, level).won).toBeGreaterThanOrEqual(0.9);
});

test('a much stronger monster wins', () => {
  expect(duel('warrior', Kind.koshchei, 20, { items: [], fights: 3 }).won).toBe(0);
});

test('on paper the tank survives the most hits and the Mage the fewest', () => {
  const hits = (['welldigger', 'warrior', 'mage'] as const).map((id) => onPaper(id, 20).hitsToDie);
  expect(hits).toEqual(hits.toSorted((a, b) => b - a));
});
