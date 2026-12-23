import { readFileSync } from 'node:fs';
import { CLASSES, DYES } from '@damn/shared';
import { expect, test } from 'vitest';
import { parseSprite } from '../../../packages/art/src/format.js';
import { PALETTE } from '../../../packages/art/src/palette.js';
import { isUsual, replacements } from './dyes.js';

const colours = new Set<string>(Object.values(PALETTE));

test.each(CLASSES)('dyes change the clothes of the $name', ({ id }) => {
  const path = new URL(`../../../packages/art/sprites/characters/${id}.sprite`, import.meta.url);
  const { frames } = parseSprite(`characters/${id}`, readFileSync(path, 'utf8'));
  const letters = new Set([...frames.values()].flat().join(''));
  const used = new Set([...letters].map((letter) => PALETTE[letter as keyof typeof PALETTE]));
  for (const dye of DYES)
    for (const [from, to] of replacements(id, dye)) {
      expect(used).toContain(from);
      expect(colours).toContain(to);
    }
  // At most the dye that is like the clothes themselves is left out.
  expect(DYES.filter((dye) => isUsual(id, dye)).length).toBeLessThanOrEqual(1);
});
