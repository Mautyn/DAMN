import { CLASS_ITEMS, type ClassId, type Vector } from '@damn/shared';
import type { AnimationName } from './atlas.js';
import { hash } from './startScene.js';

/** One small picture of an effect. */
export interface Particle {
  name: AnimationName;
  frame: number;
  /** Where it stands on the ground, in tiles from the middle of the effect. */
  x: number;
  y: number;
  /** How high above that place it is, in tiles. */
  height: number;
}

/** How far around a player the pictures appear that show who is affected, in tiles. */
const AROUND = 0.6;
/** How many pictures rise around a player at once. */
const RISING = 3;
const FALL_SECONDS = 0.15;
const FALL_HEIGHT = 2;
const ARROWS_PER_SECOND = 8;
const STUCK_SECONDS = 0.5;
const FLAMES = 5;
const PUFFS = 4;

/** The same number from 0 to 1 every time for the same arguments. */
const random = (a: number, b: number) => (hash(a, b) % 1000) / 1000;

/** A place inside a circle, spread evenly. */
function scatter(seed: number, i: number, radius: number): Vector {
  const angle = random(seed + i, 1) * 2 * Math.PI;
  const away = Math.sqrt(random(seed + i, 2)) * radius;
  return { x: Math.cos(angle) * away, y: Math.sin(angle) * away };
}

/** Pictures that appear around a player, rise and disappear, over and over. */
function rising(name: AnimationName, age: number, seed: number) {
  const seconds = 0.9;
  return Array.from({ length: RISING }, (_, i): Particle | null => {
    const time = age / seconds - i / RISING;
    const round = Math.floor(time);
    if (round < 0) return null;
    const place = scatter(seed, i + round * RISING, AROUND);
    return { name, frame: i, ...place, height: 0.2 + (time - round) * 0.9 };
  });
}

/**
 * What an effect looks like this many seconds after it began. Few and small pictures, so that the
 * projectiles of monsters stay the first thing the player sees. A test guards it.
 */
export function particlesOf(classId: ClassId, age: number, seed: number): Particle[] {
  const { radius, duration } = CLASS_ITEMS[classId];
  const list = (): (Particle | null)[] => {
    switch (classId) {
      case 'warrior':
        return rising('effects/note/rise', age, seed);
      case 'welldigger':
        return rising('effects/glint/rise', age, seed);
      case 'herbalist':
        return rising('effects/herb/rise', age, seed);
      case 'shade':
        return Array.from({ length: PUFFS }, (_, i) => {
          const frame = Math.floor(age * 12);
          const name = 'effects/smoke/puff';
          return frame < 3 ? { name, frame, ...scatter(seed, i, AROUND), height: 0 } : null;
        });
      case 'archer':
        return Array.from({ length: ARROWS_PER_SECOND * duration }, (_, i) => {
          const time = age - i / ARROWS_PER_SECOND;
          if (time < 0 || time > FALL_SECONDS + STUCK_SECONDS) return null;
          const height = Math.max(0, 1 - time / FALL_SECONDS) * FALL_HEIGHT;
          const name = height > 0 ? 'effects/arrow-rain/fall' : 'effects/arrow-rain/stuck';
          return { name, frame: 0, ...scatter(seed, i, radius), height };
        });
      case 'mage':
        return Array.from({ length: FLAMES }, (_, i) => ({
          name: 'effects/flame/burn',
          frame: Math.floor(age * 4) + i,
          ...scatter(seed, i, radius * 0.8),
          height: 0,
        }));
    }
  };
  return list().filter((particle) => particle !== null);
}
