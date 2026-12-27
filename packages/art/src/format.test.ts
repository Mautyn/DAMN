import { expect, test } from 'vitest';
import { pack, parseSprite } from './format.js';
import { PALETTE } from './palette.js';

test('the palette has 38 distinct colours', () => {
  expect(new Set(Object.values(PALETTE)).size).toBe(38);
});

test('a frame can copy an earlier one and replace rows', () => {
  const s = parseSprite('ui/x', 'size 2 2\n# note\nframe a-0\n01\n..\nframe a-1 from a-0\n1: 22');
  expect(s.frames.get('a-0')).toEqual(['01', '..']);
  expect(s.frames.get('a-1')).toEqual(['01', '22']);
});

test('a trim marks pixels of a frame', () => {
  const s = parseSprite('ui/x', 'size 2 2\nframe a-0\n01\n.2\ntrim a-0\n1: .3\nframe b-0\n00\n00');
  expect(s.trims.get('a-0')).toEqual(['..', '.3']);
  expect(s.frames.get('b-0')).toEqual(['00', '00']);
});

test('parts mark what a weapon is made of', () => {
  const s = parseSprite('ui/x', 'size 2 2\nframe a-0\n01\n.2\nparts a-0\n0: .b\n1: .g');
  expect(s.parts.get('a-0')).toEqual(['.b', '.g']);
  expect(s.trims.size).toBe(0);
});

test.each([
  ['ui/x', 'size 2 1\nframe a-0\n00\nparts a-0\n0: b1', 'may contain only'],
  ['ui/x', 'size 2 1\nframe a-0\n0.\ntrim a-0\n0: 11', 'only painted pixels'],
  ['ui/x', 'size 2 1\nframe a-0\n00\ntrim a-0\n0: 14', 'may contain only'],
  ['ui/x', 'size 2 1\nframe a-0\n00\ntrim a-0\n0: 1', '1 characters instead of 2'],
  ['ui/x', 'size 2 1\nframe a-0\n00\ntrim b-0', 'no frame b-0'],
  ['ui/x', 'size 2 1\nframe a-0\n0Z', 'x.sprite:3: colour "Z" is not in the palette'],
  ['ui/x', 'size 2 1\nframe a-0\n0u', 'reserved'],
  ['ui/x', 'size 2 1\nframe a-0\n0A', 'reserved'],
  ['ui/x', 'size 2 1\nframe a-0\n000', '3 characters instead of 2'],
  ['ui/x', 'size 2 2\nframe a-0\n00', '1 rows instead of 2'],
  ['ui/x', 'size 2 1\nframe a-0\n00\nframe b-0 from c-0', 'no frame c-0'],
  ['ui/x', 'size 2 1\nframe a-0\n00\nframe a-0\n00', 'already exists'],
  ['characters/x', 'size 8 8', 'not allowed'],
  ['ui/x', '', 'no frames'],
])('rejects invalid file %s %j', (id, text, message) => {
  expect(() => parseSprite(id, text)).toThrow(message);
});

test('a monster projectile may use the reserved colour', () => {
  expect(parseSprite('monster-projectiles/x', 'size 2 1\nframe a-0\nuv').frames.size).toBe(1);
});

test('sprites in the atlas and the borders around them do not overlap', () => {
  const rects = Array.from({ length: 60 }, (_, i) => ({ w: 5 + (i % 7), h: 4 + (i % 11) }));
  const { placed, height } = pack(rects, 64);
  const used = new Set<number>();
  expect(placed).toHaveLength(rects.length);
  placed.forEach((p) => {
    expect(p.x + p.w).toBeLessThan(64);
    expect(p.y + p.h).toBeLessThan(height);
    // With the border of a tile.
    for (let y = p.y - 1; y <= p.y + p.h; y++)
      for (let x = p.x - 1; x <= p.x + p.w; x++) {
        expect(used.has(y * 64 + x)).toBe(false);
        used.add(y * 64 + x);
      }
  });
});
