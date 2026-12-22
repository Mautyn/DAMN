import { expect, test } from 'vitest';
import { CUTS, placeOf, remainsOf, REMAINS_SECONDS, splintersOf } from './debrisPieces.js';

test('a dying monster falls apart from where its picture was, and stays near', () => {
  const at = { x: 10, y: 20 };
  for (const size of [1, 1.5, 3]) {
    const pieces = remainsOf(at, size, size);
    expect(pieces).toHaveLength(CUTS ** 2);
    const first = pieces.map((piece) => placeOf(piece, 0));
    // The top left block and the bottom right one.
    expect(first[0]?.x).toBeCloseTo(at.x - (size * 3) / 8);
    expect(first[0]?.y).toBeCloseTo(at.y - (size * 7) / 8);
    expect(first.at(-1)?.x).toBeCloseTo(at.x + (size * 3) / 8);
    expect(first.at(-1)?.y).toBeCloseTo(at.y - size / 8);
    for (const piece of pieces) {
      const { x, y } = placeOf(piece, REMAINS_SECONDS);
      expect(Math.abs(x - at.x)).toBeLessThanOrEqual(size);
      expect(Math.abs(y - at.y)).toBeLessThanOrEqual(size);
    }
  }
});

test('splinters fly back from what was hit', () => {
  for (const piece of splintersOf({ x: 5, y: 5 }, 0)) expect(placeOf(piece, 1).x).toBeLessThan(5);
});
