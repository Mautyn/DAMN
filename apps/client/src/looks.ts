import { Look } from '@damn/shared';
import type { AnimationName } from './atlas.js';

/** What a projectile looks like on the screen. */
export interface Appearance {
  name: AnimationName;
  /** Points where it flies when left out. */
  turning?: 'spins' | 'upright';
  /** The colour of what breaks off when it hits, from the palette. */
  splinters: string;
  /** The colour of the trail it leaves on the ground. Never for monsters, see docs/GDD.md. */
  trail?: string;
}

const STEEL = '#77758a';
const WOOD = '#9c6e44';
const WATER = '#40748c';
const GREEN = '#526a3c';
const FIRE = '#b8452e';
const SHADOW = '#4b4859';
/** Darker than the colours reserved for projectiles of monsters, so that it is no threat. */
const THREAT = '#881f2a';

export const LOOKS: Record<Look, Appearance> = {
  [Look.slash]: { name: 'projectiles/slash/fly', splinters: STEEL },
  [Look.pickaxe]: { name: 'projectiles/pickaxe/fly', turning: 'spins', splinters: STEEL },
  [Look.arrow]: { name: 'projectiles/arrow/fly', splinters: WOOD },
  [Look.dagger]: { name: 'projectiles/dagger/fly', splinters: STEEL },
  [Look.bolt]: { name: 'projectiles/bolt/fly', splinters: WATER, trail: WATER },
  [Look.leaf]: { name: 'projectiles/leaf/fly', splinters: GREEN, trail: GREEN },
  [Look.axe]: { name: 'projectiles/axe/fly', turning: 'spins', splinters: STEEL },
  [Look.fireball]: { name: 'projectiles/fireball/fly', splinters: FIRE, trail: FIRE },
  [Look.icicle]: { name: 'projectiles/icicle/fly', splinters: WATER, trail: WATER },
  [Look.raven]: { name: 'projectiles/raven/fly', splinters: SHADOW, trail: SHADOW },
  [Look.star]: { name: 'projectiles/star/fly', turning: 'spins', splinters: STEEL },
  [Look.quarrel]: { name: 'projectiles/quarrel/fly', splinters: WOOD },
  [Look.spike]: { name: 'projectiles/spike/fly', splinters: GREEN },
  [Look.droplet]: {
    name: 'monster-projectiles/droplet/fly',
    turning: 'upright',
    splinters: THREAT,
  },
  [Look.bone]: { name: 'monster-projectiles/bone/fly', turning: 'spins', splinters: THREAT },
  [Look.feather]: { name: 'monster-projectiles/feather/fly', splinters: THREAT },
  [Look.sickle]: { name: 'monster-projectiles/sickle/fly', turning: 'spins', splinters: THREAT },
  [Look.fang]: { name: 'monster-projectiles/fang/fly', splinters: THREAT },
  [Look.spore]: { name: 'monster-projectiles/spore/fly', turning: 'upright', splinters: THREAT },
  [Look.thorn]: { name: 'monster-projectiles/thorn/fly', splinters: THREAT },
  [Look.needle]: { name: 'monster-projectiles/needle/fly', splinters: THREAT },
  [Look.wisp]: { name: 'monster-projectiles/wisp/fly', splinters: THREAT },
  [Look.bubble]: { name: 'monster-projectiles/bubble/fly', turning: 'upright', splinters: THREAT },
  [Look.trident]: { name: 'monster-projectiles/trident/fly', splinters: THREAT },
  [Look.claw]: { name: 'monster-projectiles/claw/fly', splinters: THREAT },
  [Look.spark]: { name: 'monster-projectiles/spark/fly', turning: 'spins', splinters: THREAT },
  [Look.flame]: { name: 'monster-projectiles/flame/fly', splinters: THREAT },
  [Look.horn]: { name: 'monster-projectiles/horn/fly', splinters: THREAT },
  [Look.eye]: { name: 'monster-projectiles/eye/fly', turning: 'upright', splinters: THREAT },
  [Look.skull]: { name: 'monster-projectiles/skull/fly', turning: 'upright', splinters: THREAT },
};

/** Turns per second of whatever spins. */
const SPIN = 2;
/** It spins in steps, like everything else in pixel art. */
const SPIN_STEPS = 8;

/** The rotation of the picture in radians, for a projectile flying in this direction. */
export function rotationOf(look: Look, heading: number, time: number) {
  const { turning } = LOOKS[look];
  if (turning === 'upright') return 0;
  if (turning === 'spins') return (Math.floor(time * SPIN * SPIN_STEPS) / SPIN_STEPS) * 2 * Math.PI;
  return heading;
}
