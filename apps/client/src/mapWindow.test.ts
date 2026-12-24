import { Location } from '@damn/shared';
import { expect, test } from 'vitest';
import { keepInside, obstacleTo, wholeScale } from './mapWindow.js';

test('the map opens as near as it can while all of it is visible', () => {
  expect(wholeScale({ width: 1024, height: 1024 })).toBe(8);
  expect(wholeScale({ width: 49, height: 40 })).toBe(0.5);
  expect(wholeScale({ width: 60, height: 130 })).toBe(2);
});

test('the view stays on the map, and a small map stays in the middle', () => {
  const outlands = { width: 1024, height: 1024 };
  expect(keepInside({ x: 0, y: 700 }, outlands, 4)).toEqual({ x: 256, y: 700 });
  expect(keepInside({ x: 0, y: 700 }, outlands, 8)).toEqual({ x: 512, y: 512 });
  expect(keepInside({ x: 0, y: 0 }, { width: 49, height: 40 }, 0.5)).toEqual({ x: 24.5, y: 20 });
});

test('the window says why nobody can be reached', () => {
  const ready = { pause: 0, isFighting: false };
  expect(obstacleTo(Location.outlands, ready)).toBe('');
  expect(obstacleTo(Location.town, ready)).toContain('Outlands');
  expect(obstacleTo(Location.outlands, { ...ready, isFighting: true })).toContain('fight');
  expect(obstacleTo(Location.outlands, { ...ready, pause: 21 })).toBe('Ready in 2 s.');
});
