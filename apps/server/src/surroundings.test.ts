import { expect, test } from 'vitest';
import { Grid } from './grid.js';
import { Surroundings } from './surroundings.js';

test('knows everyone within reach of any point, also at the corner of the map', () => {
  const players = [
    { x: 0.5, y: 0.5 },
    { x: 100, y: 40 },
    { x: 110, y: 50 },
  ];
  const surroundings = new Surroundings(players, 24);
  for (let y = 0; y < 128; y += 3)
    for (let x = 0; x < 128; x += 3) {
      const near = surroundings.near({ x, y });
      for (const player of players)
        if (Math.abs(player.x - x) <= 24 && Math.abs(player.y - y) <= 24)
          expect(near).toContain(player);
    }
  expect(surroundings.near({ x: 60, y: 120 })).toBeUndefined();
});

test('a grid finds everything around a point, with a different reach on each axis', () => {
  const points = Array.from({ length: 900 }, (_, i) => ({ x: i % 30, y: Math.floor(i / 30) }));
  const grid = new Grid(points);
  for (const at of [points[0], points[465], points[899]]) {
    if (!at) throw new Error('No point');
    const found = grid.between(at, at, { x: 9, y: 4 });
    const expected = points.filter(
      ({ x, y }) => Math.abs(x - at.x) <= 9 && Math.abs(y - at.y) <= 4,
    );
    expect(found).toEqual(expect.arrayContaining(expected));
    expect(found.length).toBeLessThan(points.length / 2);
  }
});
