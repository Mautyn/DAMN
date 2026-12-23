import { CLASS_ITEMS, ITEMS, specialOf, type ClassId, type SpecialId } from '@damn/shared';
import { expect, test } from 'vitest';
import { lookOf, STRIKES } from './effectLooks.js';
import { particlesOf } from './effectParticles.js';
import atlas from './generated/atlas.json';

/** Every look of a class item in the game: that of the basic ones, the rare ones and the sets. */
const LOOKS = [
  ...new Map(
    [...ITEMS.values()].flatMap(({ kind, class: classId, special = null }) =>
      kind === 'classItem' && classId
        ? [[`${classId} ${special ?? 'basic'}`, { classId, special }] as const]
        : [],
    ),
  ),
].map(([name, look]) => ({ name, ...look }));

/** All moments of an effect. */
function* moments(classId: ClassId, special: SpecialId | null) {
  for (let age = 0; age < CLASS_ITEMS[classId].duration; age += 0.05)
    yield particlesOf(classId, special, age, 7);
}

test('every rare item and every set has a look of its own', () => {
  // Three rare items and three sets.
  expect(LOOKS).toHaveLength(6 * 7);
  expect(new Set(LOOKS.map(({ classId, special }) => lookOf(classId, special))).size).toBe(42);
});

test.each(LOOKS)('the item is seen where it works: $name', ({ classId, special }) => {
  const reach = Math.max(1, CLASS_ITEMS[classId].radius, special ? specialOf(special).radius : 0);
  let most = 0;
  for (const particles of moments(classId, special)) {
    most = Math.max(most, particles.length);
    for (const { x, y, height } of particles) {
      expect(Math.hypot(x, y)).toBeLessThanOrEqual(Math.max(2, reach));
      expect(height).toBeGreaterThanOrEqual(0);
    }
  }
  expect(most).toBeGreaterThan(0);
});

test.each(LOOKS)('the item leaves the ground free for threats: $name', ({ classId, special }) => {
  const { radius, range } = CLASS_ITEMS[classId];
  // What surrounds the player spreads as far as the special reaches.
  const reach = special && range === 0 ? Math.max(radius, specialOf(special).radius) : radius;
  // At least the square of 3 × 3 tiles around a player.
  const area = Math.max(3 * 3, Math.PI * reach ** 2);
  for (const particles of moments(classId, special)) {
    const covered = particles.map(({ name }) => {
      const [first] = atlas.animations[name] as [keyof typeof atlas.frames];
      const { w, h } = atlas.frames[first].frame;
      return (w * h) / 16 ** 2;
    });
    expect(covered.reduce((sum, part) => sum + part, 0) / area).toBeLessThan(0.12);
  }
});

test('a rare item does not look like the basic one', () => {
  for (const { classId, special } of LOOKS)
    if (special)
      expect(particlesOf(classId, special, 0.1, 7)).not.toEqual(particlesOf(classId, null, 0.1, 7));
});

test('what strikes monsters is small enough to leave them visible', () => {
  for (const name of Object.values(STRIKES)) {
    const [first] = atlas.animations[name] as [keyof typeof atlas.frames];
    const { w, h } = atlas.frames[first].frame;
    expect(w * h).toBeLessThanOrEqual(12 * 26);
  }
});

test('two effects of the same kind do not look like copies', () => {
  expect(particlesOf('mage', null, 1, 1)).not.toEqual(particlesOf('mage', null, 1, 2));
});
