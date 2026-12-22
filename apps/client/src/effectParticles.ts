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
const FALL_SECONDS = 0.2;
const FALL_HEIGHT = 5;
const ARROWS_PER_SECOND = 24;
const FLAMES = 34;
const BLASTS = 26;
const BLAST = { name: 'effects/blast/boom', frames: 5 } as const;
const SMOKE = { name: 'effects/smoke/puff', frames: 4 } as const;

/** The same number from 0 to 1 every time for the same arguments. */
const random = (a: number, b: number) => (hash(a, b) % 1000) / 1000;

/** A place inside a circle, spread evenly. */
function scatter(seed: number, i: number, radius: number): Vector {
  const angle = random(seed + i, 1) * 2 * Math.PI;
  const away = Math.sqrt(random(seed + i, 2)) * radius;
  return { x: Math.cos(angle) * away, y: Math.sin(angle) * away };
}

/** Pictures that appear in random places around, rise and disappear, over and over. */
function rising(name: AnimationName, count: number, radius: number, age: number, seed: number) {
  const seconds = 0.9;
  return Array.from({ length: count }, (_, i): Particle | null => {
    const time = age / seconds - i / count;
    const round = Math.floor(time);
    if (round < 0) return null;
    const place = scatter(seed, i + round * count, radius);
    return { name, frame: i, ...place, height: 0.2 + (time - round) * 0.9 };
  });
}

/** Pictures that play their animation once, starting one after another from the middle. */
function bursting(
  { name, frames }: { name: AnimationName; frames: number },
  count: number,
  radius: number,
  age: number,
  seed: number,
) {
  return Array.from({ length: count }, (_, i): Particle | null => {
    const place = scatter(seed, i, radius);
    const start = (Math.hypot(place.x, place.y) / radius) * 0.15;
    const frame = Math.floor((age - start) * 14);
    return frame >= 0 && frame < frames ? { name, frame, ...place, height: 0 } : null;
  });
}

/** What an effect looks like this many seconds after it began. */
export function particlesOf(classId: ClassId, age: number, seed: number): Particle[] {
  const { radius, duration } = CLASS_ITEMS[classId];
  const list = (): (Particle | null)[] => {
    switch (classId) {
      case 'warrior':
        return rising('effects/note/rise', 5, AROUND, age, seed);
      case 'welldigger':
        return rising('effects/glint/rise', 8, AROUND * 1.5, age, seed);
      case 'herbalist':
        return rising('effects/herb/rise', 40, radius, age, seed);
      case 'shade':
        return bursting(SMOKE, 7, AROUND, age, seed);
      case 'archer':
        return Array.from({ length: ARROWS_PER_SECOND * duration }, (_, i) => {
          const time = age - i / ARROWS_PER_SECOND;
          const place = scatter(seed, i, radius);
          if (time < 0 || time > 1) return null;
          const height = Math.max(0, 1 - time / FALL_SECONDS) * FALL_HEIGHT;
          const name = height > 0 ? 'effects/arrow-rain/fall' : 'effects/arrow-rain/stuck';
          return { name, frame: 0, ...place, height };
        });
      case 'mage':
        return [
          ...Array.from({ length: FLAMES }, (_, i) => ({
            name: 'effects/flame/burn' as const,
            frame: Math.floor(age * 8) + i,
            ...scatter(seed, i, radius),
            height: 0,
          })),
          ...bursting(BLAST, BLASTS, radius, age, seed + 100),
        ];
    }
  };
  return list().filter((particle) => particle !== null);
}
