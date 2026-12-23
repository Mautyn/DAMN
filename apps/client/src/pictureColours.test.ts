import { expect, test } from 'vitest';
import { commonColours } from './pictureColours.js';

const pixels = (...list: [number, number, number, number, number][]) =>
  list.flatMap(([count, ...pixel]) => Array.from({ length: count }, () => pixel).flat());

test('a picture is known by its common colours, without outlines and shadows', () => {
  const picture = pixels(
    [9, 8, 7, 12, 255],
    [8, 200, 200, 200, 128],
    [3, 143, 156, 76, 255],
    [5, 82, 106, 60, 255],
  );
  expect(commonColours(picture)).toEqual(['#526a3c', '#8f9c4c']);
});

test('a dark picture has its lightest colour', () => {
  expect(commonColours(pixels([9, 8, 7, 12, 255], [2, 49, 27, 72, 255]))).toEqual(['#311b48']);
});
