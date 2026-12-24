import { CLASS_ITEMS, FEATS, ITEMS, type Vector } from '@damn/shared';
import { expect, test } from 'vitest';
import { piecesOf, shadesOf, stoneAt } from './feats.js';
import atlas from './generated/atlas.json';

const at: Vector = { x: 20, y: 20 };
const spots = [
  { x: 17, y: 20 },
  { x: 21, y: 22 },
];
const shades = { dark: '#000000', light: '#ffffff' };

test.each(FEATS)('a %s shows something for a moment, with pictures that exist', (feat) => {
  const pieces = piecesOf({ t: 'feat', feat, player: 1, ...at, spots }, shades);
  expect(pieces.length).toBeGreaterThan(0);
  for (const piece of pieces) {
    expect(piece.seconds + (piece.delay ?? 0)).toBeLessThan(1.5);
    if (piece.kind !== 'picture') continue;
    expect(atlas.animations).toHaveProperty([piece.name]);
    // What covers monsters is gone at once, so that nobody loses sight of them.
    if (piece.above) expect(piece.seconds).toBeLessThan(0.7);
  }
});

test('thorns grow under every monster they hurt', () => {
  const pieces = piecesOf({ t: 'feat', feat: 'thorns', player: 1, ...at, spots }, shades);
  expect(pieces.flatMap((piece) => (piece.kind === 'picture' ? [piece.at] : []))).toEqual(spots);
});

test('the blade flies as fast as the server says, and as far', () => {
  const { reach, speed } = CLASS_ITEMS.warrior.blade;
  const end = { x: at.x + reach, y: at.y };
  const [blade] = piecesOf({ t: 'feat', feat: 'cleave', player: 1, ...at, spots: [end] }, shades);
  expect(blade).toMatchObject({ at, to: end, seconds: reach / speed });
});

test('stones circle around their owner, away from each other', () => {
  const stones = Array.from({ length: CLASS_ITEMS.welldigger.stones.count }, (_, i) =>
    stoneAt(at, 0.7, i),
  );
  for (const [i, stone] of stones.entries())
    for (const other of stones.slice(i + 1))
      expect(Math.hypot(stone.x - other.x, stone.y - other.y)).toBeGreaterThan(0.8);
});

test('the feats of a rare item have colours of their own', () => {
  for (const { kind, class: classId, special } of ITEMS.values()) {
    if (kind !== 'classItem' || !classId || !special) continue;
    const { dark, light } = shadesOf({ class: classId, special });
    expect(dark).toMatch(/^#[0-9a-f]{6}$/);
    expect(light).toMatch(/^#[0-9a-f]{6}$/);
  }
  const usual = shadesOf({ class: 'mage', special: null });
  expect(shadesOf({ class: 'mage', special: 'skulls' })).not.toEqual(usual);
});
