import type { Vector } from '@damn/shared';
import { expect, test } from 'vitest';
import { createView, TILE } from './view.js';

const CENTRE = { x: 100.3, y: 50.7 };

/** A view after holding a key for this many seconds. */
function turned(rotation: number, seconds: number, scale = 4) {
  const view = createView();
  view.resize(scale);
  for (let i = 0; i < Math.round(seconds * 60); i++) view.update(1 / 60, rotation, CENTRE);
  return view;
}

const close = (a: Vector, b: Vector) => {
  expect(a.x).toBeCloseTo(b.x, 6);
  expect(a.y).toBeCloseTo(b.y, 6);
};

test('without turning a place is the point in pixels', () => {
  const view = createView();
  expect(view.place({ x: 3.5, y: 7 }, { x: 0, y: -1 })).toEqual({ x: 3.5 * TILE, y: 6 * TILE });
  expect(view.pointAt({ x: 32, y: 16 })).toEqual({ x: 2, y: 1 });
  expect(view.standing(5, 4)).toEqual({ feet: 2, nearer: 2 });
});

test('turning right moves what is on the right of the screen up', () => {
  const view = turned(1, 0.5);
  const east = view.toScreen({ x: 1, y: 0 });
  expect(east.y).toBeLessThan(-0.9);
});

test('a held key turns the camera all the way round', () => {
  let farthest = 0;
  const view = createView();
  for (let i = 0; i < 180; i++) {
    view.update(1 / 60, 1, CENTRE);
    expect(Math.abs(view.angle())).toBeLessThanOrEqual(Math.PI);
    farthest = Math.max(farthest, view.angle());
  }
  // It came back from the other side.
  expect(farthest).toBeGreaterThan(3);
});

test('it turns as far at any frame rate, and stops', () => {
  const angleAt = (rate: number) => {
    const view = createView();
    for (let i = 0; i < rate / 2; i++) view.update(1 / rate, 1, CENTRE);
    for (let i = 0; i < rate; i++) view.update(1 / rate, 0, CENTRE);
    const { version } = view;
    const before = version();
    view.update(1 / rate, 0, CENTRE);
    expect(version()).toBe(before);
    return view.angle();
  };
  expect(Math.abs(angleAt(30) - angleAt(144))).toBeLessThan(0.05);
});

test('the player stays in place while the world turns', () => {
  const view = createView();
  for (let i = 0; i < 30; i++) {
    view.update(1 / 60, -1, CENTRE);
    expect(view.place(CENTRE)).toEqual({ x: 0, y: 0 });
  }
});

test('the mouse finds the point that is drawn under it', () => {
  const view = turned(-1, 0.4);
  const point = { x: 104, y: 47 };
  const found = view.pointAt(view.place(point));
  expect(Math.hypot(found.x - point.x, found.y - point.y)).toBeLessThan(0.02);
  close(view.toWorld(view.toScreen({ x: 0.6, y: -0.8 })), { x: 0.6, y: -0.8 });
});

test('everything stands on whole screen pixels', () => {
  const { x, y } = turned(1, 0.3, 3).place({ x: 95.1, y: 52.9 });
  expect((x * 3) % 1).toBeCloseTo(0, 6);
  expect((y * 3) % 1).toBeCloseTo(0, 6);
});

test('resetting goes back to exactly north', () => {
  const view = turned(1, 1.7);
  view.reset();
  for (let i = 0; i < 60; i++) view.update(1 / 60, 0, CENTRE);
  expect(view.angle()).toBe(0);
  expect(view.toScreen({ x: 1, y: 2 })).toEqual({ x: 1, y: 2 });
});
