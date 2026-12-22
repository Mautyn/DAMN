import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { buildFont, FONT_HEIGHT, parseGlyphs, toRects } from './font.js';

const source = readFileSync(new URL('../sprites/ui/font.glyphs', import.meta.url), 'utf8');

test('glyphs are read side by side and filled up to the full height', () => {
  const glyphs = parseGlyphs('// note\nspace 2\nglyphs 3: A i\n.#.  #\n#.#  .');
  expect(glyphs.get(' ')).toEqual(Array(FONT_HEIGHT).fill('..'));
  expect(glyphs.get('A')).toEqual([...Array(3).fill('...'), '.#.', '#.#', ...Array(7).fill('...')]);
  expect(glyphs.get('i')?.[3]).toBe('#');
});

test.each([
  ['#.#', 'row before the first'],
  ['glyphs 0: A B\n#.#', '1 glyphs in the row instead of 2'],
  ['glyphs 0: A\n#.#\n#.', 'is 2 px wide here and 3 px above'],
  ['glyphs 0: A\n#x', 'may contain only'],
  ['glyphs 0: A A\n# #', 'already exists'],
  ['glyphs 0: AB\n#', 'not one character'],
  ['glyphs 11: A\n#\n#', 'more than 12 rows'],
  ['glyphs 0: A', 'has no rows'],
])('rejects invalid glyphs %j', (text, message) => {
  expect(() => parseGlyphs(text)).toThrow(message);
});

test('the font has ASCII, Polish letters and the dots of a password field', () => {
  const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
  const glyphs = parseGlyphs(source);
  const missing = [...ascii, ...'ĄĆĘŁŃÓŚŹŻąćęłńóśźż…–—’„”×·•●'].filter((c) => !glyphs.has(c));
  expect(missing).toEqual([]);
});

test('no two characters look the same', () => {
  const seen = new Map<string, string>();
  for (const [char, rows] of parseGlyphs(source)) {
    const shape = rows.join('\n');
    expect(seen.get(shape), `looks like "${char}"`).toBeUndefined();
    seen.set(shape, char);
  }
});

test('digits are equally wide, so that changing numbers do not jump', () => {
  const glyphs = parseGlyphs(source);
  expect(new Set([...'0123456789'].map((c) => glyphs.get(c)?.[0]?.length)).size).toBe(1);
});

test('rectangles cover exactly the ink', () => {
  for (const rows of parseGlyphs(source).values()) {
    const drawn = rows.map((row) => Array(row.length).fill('.'));
    for (const { x, y, w, h } of toRects(rows))
      for (let row = y; row < y + h; row++) drawn[row]?.fill('#', x, x + w);
    expect(drawn.map((row) => row.join(''))).toEqual(rows);
  }
});

test('the font file has a valid checksum', () => {
  const file = buildFont('Test', parseGlyphs(source));
  let sum = 0;
  for (let i = 0; i < file.length; i += 4) sum = (sum + file.readUInt32BE(i)) >>> 0;
  expect(sum).toBe(0xb1b0afba);
});
