import type { Attack } from './monster.js';
import { Look } from './projectile.js';

/** The pieces that the patterns of monsters and the rites of bosses are made of. */

export const DROPLET: Attack = {
  look: Look.droplet,
  speed: 7,
  range: 7,
  piercing: false,
  hostile: true,
  damage: 12,
  projectiles: 1,
  spread: 0,
  pause: 0.9,
};

/** A fan of projectiles with this angle between neighbours. */
export const fan = (
  projectiles: number,
  spread: number,
  changes: Partial<Attack> = {},
): Attack => ({
  ...DROPLET,
  projectiles,
  spread,
  ...changes,
});
/** Projectiles in all directions. */
export const ring = (projectiles: number, changes: Partial<Attack> = {}) =>
  fan(projectiles, (2 * Math.PI) / projectiles, { speed: 5, pause: 2, ...changes });

/** A turn of this many degrees. */
export const degrees = (angle: number) => (angle * Math.PI) / 180;
