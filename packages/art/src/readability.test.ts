import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { parseSprite } from './format.js';
import { PALETTE, RESERVED, RESERVED_CORE, RESERVED_DIR, RESERVED_RINGS } from './palette.js';

type Colour = keyof typeof PALETTE;
const SPRITES = new URL('../sprites/', import.meta.url);
const read = (id: string) =>
  parseSprite(id, readFileSync(new URL(`${id}.sprite`, SPRITES), 'utf8')).frames;
const idsIn = (directory: string) =>
  readdirSync(new URL(directory, SPRITES)).map((file) => directory + file.replace('.sprite', ''));
/** The colours around the core of monster projectiles. The core is brighter still. */
const RINGS = [...RESERVED_RINGS] as Colour[];
const MIN_CONTRAST = 2.5;
/** Small accents, such as an ember or a bone, may be brighter than the ground. */
const MAX_ACCENTS = 0.1;

const channels = (colour: Colour) =>
  [1, 3, 5].map((i) => parseInt(PALETTE[colour].slice(i, i + 2), 16));

/** Relative luminance as defined by WCAG. */
function luminance(colour: Colour) {
  const [r = 0, g = 0, b = 0] = channels(colour).map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const darkestRing = Math.min(...RINGS.map(luminance));

const isReadableOn = (ground: Colour) =>
  (darkestRing + 0.05) / (luminance(ground) + 0.05) >= MIN_CONTRAST;

test.each(idsIn('tiles/'))('monster projectiles are readable against %s', (id) => {
  for (const [name, rows] of read(id)) {
    const pixels = [...rows.join('')].filter((c) => c !== '.') as Colour[];
    const accents = pixels.filter((c) => !isReadableOn(c));
    expect(accents.length / pixels.length, name).toBeLessThan(MAX_ACCENTS);
  }
});

test('the colours of threats are more vivid than all the others', () => {
  const vividness = (colour: Colour) =>
    Math.max(...channels(colour)) - Math.min(...channels(colour));
  const others = (Object.keys(PALETTE) as Colour[]).filter((c) => !RESERVED.includes(c));
  expect(Math.min(...RINGS.map(vividness))).toBeGreaterThan(Math.max(...others.map(vividness)));
});

test.each(idsIn(RESERVED_DIR))('%s has a bright core, a vivid ring and an outline', (id) => {
  for (const [name, rows] of read(id)) {
    const pixels = [...rows.join('')].filter((c) => c !== '.' && c !== '0');
    const core = pixels.filter((c) => c === RESERVED_CORE);
    expect(core.length / pixels.length, name).toBeGreaterThan(0.2);
    expect(core.length, name).toBeLessThan(pixels.length);
    for (const c of pixels) expect(RESERVED, name).toContain(c);
  }
});
