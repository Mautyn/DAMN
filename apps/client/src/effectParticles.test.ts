import { CLASS_ITEMS, CLASSES } from '@damn/shared';
import { expect, test } from 'vitest';
import { particlesOf } from './effectParticles.js';
import atlas from './generated/atlas.json';

test.each(CLASSES)('the item of the $name is seen where it works', ({ id }) => {
  const { duration, radius } = CLASS_ITEMS[id];
  const reach = Math.max(1, radius);
  let most = 0;
  for (let age = 0; age < duration; age += 0.05) {
    const particles = particlesOf(id, age, 7);
    most = Math.max(most, particles.length);
    for (const { x, y, height } of particles) {
      expect(Math.hypot(x, y)).toBeLessThanOrEqual(reach);
      expect(height).toBeGreaterThanOrEqual(0);
    }
  }
  expect(most).toBeGreaterThan(1);
});

test.each(CLASSES)('the item of the $name leaves the ground free for threats', ({ id }) => {
  const { duration, radius } = CLASS_ITEMS[id];
  // At least the square of 3 × 3 tiles around a player.
  const area = Math.max(3 * 3, Math.PI * radius ** 2);
  for (let age = 0; age < duration; age += 0.05) {
    const covered = particlesOf(id, age, 7).map(({ name }) => {
      const [first] = atlas.animations[name] as [keyof typeof atlas.frames];
      const { w, h } = atlas.frames[first].frame;
      return (w * h) / 16 ** 2;
    });
    expect(covered.reduce((sum, part) => sum + part, 0) / area).toBeLessThan(0.12);
  }
});

test('two effects of the same kind do not look like copies', () => {
  expect(particlesOf('mage', 1, 1)).not.toEqual(particlesOf('mage', 1, 2));
});
