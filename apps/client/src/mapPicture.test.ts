import { expect, test } from 'vitest';
import { markerAt, pixelOf, pointAt } from './mapPicture.js';

const minimap = { width: 79, height: 41, scale: 1 };

test('a marker is as far from the middle as the player in tiles', () => {
  const frame = { ...minimap, centre: { x: 100.9, y: 50.1 } };
  expect(markerAt(frame.centre, frame)).toEqual({ x: 39, y: 20 });
  expect(markerAt({ x: 103.2, y: 48.7 }, frame)).toEqual({ x: 42, y: 18 });
});

test('someone too far away is shown whole, on the edge in their direction', () => {
  const frame = { ...minimap, centre: { x: 100, y: 100 } };
  expect(markerAt({ x: 500, y: 0 }, frame)).toEqual({ x: 76, y: 2 });
});

test('from farther away the same map takes less room', () => {
  const frame = { ...minimap, scale: 8, centre: { x: 512, y: 512 } };
  expect(pixelOf({ x: 512 + 80, y: 512 - 80 }, frame)).toEqual({ x: 49, y: 10 });
});

test('a pixel shows the point that is drawn on it', () => {
  for (const scale of [0.5, 1, 4]) {
    const frame = { width: 128, height: 128, scale, centre: { x: 300.7, y: 41.2 } };
    expect(pixelOf(pointAt({ x: 20, y: 99 }, frame), frame)).toEqual({ x: 20, y: 99 });
  }
});
