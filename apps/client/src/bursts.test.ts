import { expect, test } from 'vitest';
import { PALETTE, RESERVED } from '../../../packages/art/src/palette.js';
import type { Burst } from './burst.js';
import { BURSTS } from './bursts.js';
import { LOOKS } from './looks.js';
import { MAX_PARTICLES } from './particles.js';

const ALL = Object.entries<Burst>(BURSTS).map(([name, burst]) => ({ name, burst }));
const MUTED = Object.entries(PALETTE).flatMap(([key, colour]) =>
  RESERVED.includes(key) ? [] : [colour as string],
);

test.each(ALL)('looks nothing like a threat: $name', ({ burst }) => {
  for (const colour of [...burst.colours, ...(burst.fade ? [burst.fade] : [])])
    expect(MUTED).toContain(colour);
});

test('what breaks off projectiles is muted too', () => {
  for (const { splinters, trail } of Object.values(LOOKS)) {
    expect(MUTED).toContain(splinters);
    if (trail) expect(MUTED).toContain(trail);
  }
});

test.each(ALL)('covers nobody for long: $name', ({ burst }) => {
  expect(burst.seconds[1]).toBeLessThanOrEqual(burst.layer === 'air' ? 0.5 : 1.2);
});

test('the largest fight leaves the screen free for threats', () => {
  // The smallest view there is, without the panel. All blocks at once, as big as they get.
  const screen = (320 - 88) * 200;
  expect((MAX_PARTICLES * 4 ** 2) / screen).toBeLessThan(0.15);
});
