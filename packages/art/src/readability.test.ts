import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { parseSprite } from './format.js';
import { PALETTE } from './palette.js';

type Colour = keyof typeof PALETTE;
const TILES = new URL('../sprites/tiles/', import.meta.url);
/** The ring of every monster projectile. Its core is brighter still. */
const PROJECTILE: Colour = 'u';
const MIN_CONTRAST = 2.5;
/** Small accents, such as an ember or a bone, may be brighter than the ground. */
const MAX_ACCENTS = 0.1;

/** Relative luminance as defined by WCAG. */
function luminance(colour: Colour) {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = parseInt(PALETTE[colour].slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const isReadableOn = (ground: Colour) =>
  (luminance(PROJECTILE) + 0.05) / (luminance(ground) + 0.05) >= MIN_CONTRAST;

test.each(readdirSync(TILES))('monster projectiles are readable against tiles/%s', (file) => {
  const { frames } = parseSprite(`tiles/${file}`, readFileSync(new URL(file, TILES), 'utf8'));
  for (const [name, rows] of frames) {
    const pixels = [...rows.join('')].filter((c) => c !== '.') as Colour[];
    const accents = pixels.filter((c) => !isReadableOn(c));
    expect(accents.length / pixels.length, name).toBeLessThan(MAX_ACCENTS);
  }
});
