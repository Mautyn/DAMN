import { CLASSES, DUNGEONS, Kind } from '@damn/shared';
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

test.each([
  ['warrior', Kind.zmey, 33],
  ['shade', Kind.zmey, 33],
  ['welldigger', Kind.koshchei, 45],
  ['shade', Kind.koshchei, 45],
  ['warrior', Kind['bone-priest'], 45],
] as const)('%s has a chance alone against strong monster %i on level %i', (id, kind, level) => {
  expect(duel(id, kind, level, { fights: 10 }).won).toBeGreaterThanOrEqual(0.5);
});

// Hundreds of fights: a busy CI machine needs more than the usual 5 s for the slowest class.
test.each(CLASSES.map(({ id }) => id))(
  '%s can kill the monsters of every dungeon',
  { timeout: 30_000 },
  (id) => {
    for (const { level, monsters, elite } of Object.values(DUNGEONS)) {
      for (const kind of monsters)
        expect(duel(id, kind, level, { fights: 10 }).won, `${kind}`).toBeGreaterThanOrEqual(0.9);
      expect(duel(id, elite, level, { fights: 10 }).won, `${elite}`).toBeGreaterThanOrEqual(0.5);
    }
  },
);

test('nobody without items beats the elite of the hardest dungeon', () => {
  expect(duel('mage', Kind['chained-bies'], 50, { items: [], fights: 3 }).won).toBe(0);
});

test('on paper the tank survives the most hits and the Mage the fewest', () => {
  const hits = (['welldigger', 'warrior', 'mage'] as const).map((id) => onPaper(id, 20).hitsToDie);
  expect(hits).toEqual(hits.toSorted((a, b) => b - a));
});
