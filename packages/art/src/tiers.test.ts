import { readFileSync } from 'node:fs';
import { MODELS } from '@damn/shared';
import { expect, test } from 'vitest';
import { parseSprite } from './format.js';
import { paintTier, tiersOf, withTiers } from './tiers.js';

/** Fewer changed pixels would be easy to miss. */
const MIN_DIFFERENCE = 3;

const pictures = new Map(
  ['weapons', 'class-items', 'gear'].flatMap((file) => {
    const source = new URL(`../sprites/ui/${file}.sprite`, import.meta.url);
    return [...withTiers(parseSprite(`ui/${file}`, readFileSync(source, 'utf8')))];
  }),
);
const types = [...new Set(MODELS.map(({ type }) => type))];

test('the trim grows with the tier and keeps its shading', () => {
  const paint = (tier: number) => paintTier(['0q8q'], ['.112'], tier);
  expect(paint(0)).toEqual(['0q8q']);
  expect(paint(3)).toEqual(['043q']);
  expect(paint(8)).toEqual(['0535']);
});

test.each(types)('all tiers of %s look different', (type) => {
  const hasTierZero = MODELS.some((model) => model.type === type && model.tiers[0] === 0);
  const tiers = tiersOf(type);
  if (tiers.length < 2) return;
  const names = [
    ...(hasTierZero ? [`${type}-0`] : []),
    ...tiers.map((tier) => `${type}-${tier}-0`),
  ];
  const looks = names.map((name) => [name, pictures.get(name)?.join('') ?? ''] as const);
  looks.forEach(([name, look], i) => {
    for (const [other, before] of looks.slice(0, i)) {
      const changed = [...look].filter((colour, at) => colour !== before[at]).length;
      expect(changed, `${other} and ${name}`).toBeGreaterThanOrEqual(MIN_DIFFERENCE);
    }
  });
});
