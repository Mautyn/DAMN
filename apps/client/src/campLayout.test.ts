import { expect, test } from 'vitest';
import { campLayout } from './campLayout.js';

const FIGURE = 48;
const LABEL = 29;

test.each([
  [640, 400],
  [1280, 720],
  [1920, 1080],
  [2560, 1440],
  [3440, 1440],
  [390, 844],
  // Smaller than supported: the page then scrolls.
  [300, 150],
])('nobody in the camp is cut off or covered on %i × %i', (width, height) => {
  const camp = campLayout(width, height);
  const { panel, slots, labelWidth, title } = camp;
  expect(panel.x + panel.width).toBeLessThan(camp.width);
  // The menu and the status line are below.
  expect(panel.y + panel.height).toBeLessThanOrEqual(camp.height - 41);
  for (const { x, y } of slots) {
    expect(x - labelWidth / 2).toBeGreaterThanOrEqual(0);
    expect(x + labelWidth / 2).toBeLessThanOrEqual(panel.x);
    expect(y - FIGURE).toBeGreaterThan(title.y);
    expect(y + LABEL).toBeLessThanOrEqual(camp.height - 41);
  }
  const [left, right, front] = slots.map(({ x }) => x) as [number, number, number];
  expect(left + labelWidth / 2).toBeLessThanOrEqual(front - labelWidth / 2 + FIGURE);
  expect(front - left).toBe(right - front);
  for (const value of [...slots, ...camp.tents, camp.fire, panel, title].flatMap(({ x, y }) => [
    x,
    y,
  ]))
    expect(Number.isInteger(value)).toBe(true);
});
