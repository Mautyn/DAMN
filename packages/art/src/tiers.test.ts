import { readFileSync } from 'node:fs';
import { MAX_TIER, MODELS } from '@damn/shared';
import { expect, test } from 'vitest';
import { parseSprite } from './format.js';
import { paintTier, tiersOf, withTiers } from './tiers.js';
import { forge, MATERIALS } from './weapons.js';

/** Fewer changed pixels would be easy to miss. */
const MIN_DIFFERENCE = 3;
/** Weapons must differ at a glance: at least this part of the drawn pixels changes. */
const MIN_WEAPON_DIFFERENCE = 0.4;

const pictures = new Map(
  ['weapons', 'class-items', 'gear'].flatMap((file) => {
    const source = new URL(`../sprites/ui/${file}.sprite`, import.meta.url);
    return [...withTiers(parseSprite(`ui/${file}`, readFileSync(source, 'utf8')))];
  }),
);
const weapons = new Set(MODELS.filter(({ kind }) => kind === 'weapon').map(({ type }) => type));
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
      const painted = [...look].filter((colour) => colour !== '.' && colour !== '0').length;
      const needed = weapons.has(type) ? MIN_WEAPON_DIFFERENCE * painted : MIN_DIFFERENCE;
      expect(changed, `${other} and ${name}`).toBeGreaterThanOrEqual(needed);
    }
  });
});

test('a weapon is made of the material of its tier, except for pixels without a part', () => {
  const forged = (tier: number) => forge(['0000', '05q0', '0000'], ['....', '.b..', '....'], tier);
  expect(forged(1)).toEqual(['0000', '04q0', '0000']);
  expect(forged(3)).toEqual(['0000', '05q0', '0000']);
});

test('there is a material for every tier', () => {
  expect(MATERIALS).toHaveLength(MAX_TIER + 1);
});
