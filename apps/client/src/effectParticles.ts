import { CLASS_ITEMS, type ClassId, type SpecialId, type Vector } from '@damn/shared';
import type { AnimationName } from './atlas.js';
import { lookOf, type Layer } from './effectLooks.js';
import { hash } from './hash.js';

/** One small picture of an effect. */
export interface Particle {
  name: AnimationName;
  frame: number;
  /** Where it stands on the ground, in tiles from the middle of the effect. */
  x: number;
  y: number;
  /** How high above that place it is, in tiles. */
  height: number;
  /** Which way it goes on the ground, if its picture faces that way. It is drawn facing right. */
  heading?: Vector;
  /** How far below that place it is on the screen, however the camera is turned, in tiles. */
  below?: number;
}

/** How far around a player the pictures appear that show who is affected, in tiles. */
const AROUND = 0.6;
const RISE_SECONDS = 0.9;
const FLY_SECONDS = 0.5;
const FALL_SECONDS = 0.15;
const FALL_HEIGHT = 2;
const STUCK_SECONDS = 0.5;
/** Frames per second of pictures that play over and over, and of those that play once. */
const LOOP_RATE = 4;
const ONCE_RATE = 12;
/** What opens on the ground lies a little below the feet, in tiles. */
const BELOW = 0.4;

/** The same number from 0 to 1 every time for the same arguments. */
const random = (a: number, b: number) => (hash(a, b) % 1000) / 1000;

/** A place inside a circle, spread evenly. */
function scatter(seed: number, i: number, radius: number): Vector {
  const angle = random(seed + i, 1) * 2 * Math.PI;
  const away = Math.sqrt(random(seed + i, 2)) * radius;
  return { x: Math.cos(angle) * away, y: Math.sin(angle) * away };
}

type Positioned = Omit<Particle, 'name'> & { name?: AnimationName };

/** Where the pictures of a layer are. Null are those not there now. */
function place(
  layer: Layer,
  age: number,
  seed: number,
  { radius, duration }: { radius: number; duration: number },
): (Positioned | null)[] {
  const each = (count: number, position: (i: number) => Positioned | null) =>
    Array.from({ length: count }, (_, i) => position(i));
  const { count } = layer;
  switch (layer.motion) {
    case 'rise':
      return each(count, (i) => {
        const time = age / RISE_SECONDS - i / count;
        const round = Math.floor(time);
        if (round < 0) return null;
        const at = scatter(seed, i + round * count, layer.reach ?? AROUND);
        return { frame: i, ...at, height: 0.2 + (time - round) * 0.9 };
      });
    case 'fly':
      return each(count, (i) => {
        const part = age / FLY_SECONDS;
        if (part >= 1) return null;
        const angle = ((i + random(seed, 3)) / count) * 2 * Math.PI;
        // Fast at first, like anything thrown.
        const away = (layer.reach ?? AROUND) * (1 - (1 - part) ** 2);
        const heading = { x: Math.cos(angle), y: Math.sin(angle) };
        const frame = Math.floor(age * ONCE_RATE * 0.5);
        return { frame, x: heading.x * away, y: heading.y * away, height: 0, heading };
      });
    case 'puff': {
      const frame = Math.floor(layer.seconds ? (age / layer.seconds) * 3 : age * ONCE_RATE);
      return each(count, (i) =>
        frame < 3 ? { frame, ...scatter(seed, i, layer.reach ?? AROUND), height: 0 } : null,
      );
    }
    case 'ground':
      return each(count, (i) => ({
        frame: Math.floor(age * LOOP_RATE) + i,
        ...scatter(seed, i, radius * 0.8),
        height: 0,
      }));
    case 'open':
      return each(count, () => ({
        frame: Math.min(2, Math.floor(age * ONCE_RATE)),
        x: 0,
        y: 0,
        below: BELOW,
        height: 0,
      }));
    case 'orbit':
      return each(count, (i) => {
        const angle = (age * layer.turns + i / count) * 2 * Math.PI;
        const [x, y] = [Math.cos(angle), Math.sin(angle)];
        return {
          frame: Math.floor(age * 2 * LOOP_RATE) + i,
          x: x * layer.reach,
          y: y * layer.reach,
          height: 0,
          heading: { x: -y * layer.turns, y: x * layer.turns },
        };
      });
    case 'rain':
      return each(count * duration, (i) => {
        const time = age - i / count;
        if (time < 0 || time > FALL_SECONDS + STUCK_SECONDS) return null;
        const height = Math.max(0, 1 - time / FALL_SECONDS) * FALL_HEIGHT;
        const name = height > 0 ? layer.name : layer.stuck;
        return { name, frame: 0, ...scatter(seed, i, radius), height };
      });
  }
}

/**
 * What an effect looks like this many seconds after it began. Few and small pictures, so that the
 * projectiles of monsters stay the first thing the player sees. A test guards it.
 */
export const particlesOf = (
  classId: ClassId,
  special: SpecialId | null,
  age: number,
  seed: number,
): Particle[] =>
  lookOf(classId, special)
    .layers.filter(({ seconds = Infinity }) => age < seconds)
    .flatMap((layer) =>
      place(layer, age, seed, CLASS_ITEMS[classId]).flatMap((particle) =>
        particle ? [{ name: layer.name, ...particle }] : [],
      ),
    );
