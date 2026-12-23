import { expect, test } from 'vitest';
import { moteAt, motesOf, type Burst } from './burst.js';

const BURST: Burst = {
  colours: ['#77758a', '#adaebb'],
  count: 8,
  size: 4,
  seconds: [0.2, 0.4],
  reach: [1, 2],
  layer: 'ground',
};

test('a burst flies to all sides, and no farther than it says', () => {
  const motes = motesOf(BURST, 3);
  expect(motes).toHaveLength(8);
  const ends = motes.map((mote) => moteAt(mote, mote.seconds));
  for (const { x, y } of ends) {
    expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(1);
    expect(Math.hypot(x, y)).toBeLessThanOrEqual(2);
  }
  for (const side of [-1, 1]) {
    expect(ends.some(({ x }) => x * side > 0)).toBe(true);
    expect(ends.some(({ y }) => y * side > 0)).toBe(true);
  }
});

test('a fan stays around where it is headed', () => {
  for (const mote of motesOf({ ...BURST, spread: 1 }, 3, { heading: Math.PI / 2 })) {
    const { x, y } = moteAt(mote, mote.seconds);
    expect(Math.abs(Math.atan2(y, x) - Math.PI / 2)).toBeLessThanOrEqual(0.5);
  }
});

test('blocks fall to the ground or float up', () => {
  for (const mote of motesOf({ ...BURST, height: 1, jump: [0.5, 1] }, 3)) {
    expect(moteAt(mote, 0).height).toBe(1);
    expect(moteAt(mote, mote.seconds / 2).height).toBeGreaterThan(1);
    expect(moteAt(mote, mote.seconds).height).toBeCloseTo(0);
  }
  for (const mote of motesOf({ ...BURST, height: 1, rise: [0.5, 1] }, 3))
    expect(moteAt(mote, mote.seconds).height).toBeGreaterThanOrEqual(1.5);
});

test('a ring can close in on the middle', () => {
  for (const mote of motesOf({ ...BURST, radius: 2, ring: true, reach: [-2, -2] }, 3)) {
    const start = moteAt(mote, 0);
    const end = moteAt(mote, mote.seconds);
    expect(Math.hypot(start.x, start.y)).toBeCloseTo(2);
    expect(Math.hypot(end.x, end.y)).toBeCloseTo(0);
  }
});

test('something bigger throws more blocks, and farther', () => {
  const motes = motesOf(BURST, 3, { scale: 3 });
  expect(motes).toHaveLength(24);
  for (const { flight } of motes)
    expect(Math.hypot(flight.x, flight.y)).toBeGreaterThanOrEqual(3 - 1e-9);
});

test('two bursts do not look like copies', () => {
  expect(motesOf(BURST, 1)).not.toEqual(motesOf(BURST, 2));
});
