import type { Vector } from '@damn/shared';
import { hash } from './hash.js';

/** From the least to the most. Each block gets its own value in between. */
type Range = readonly [number, number];

/** What a handful of flying blocks looks like. Distances are in tiles and times in seconds. */
export interface Burst {
  /** From the palette, one for each block by chance. Never those reserved for threats. */
  colours: readonly string[];
  /** The colour of all blocks in the last part of their life, such as embers that go out. */
  fade?: string;
  count: number;
  /** The side of a block in art pixels. It shrinks to 2 before it is gone. */
  size: 2 | 3 | 4;
  seconds: Range;
  /** How far each block flies along the ground, fast at first. Below zero it flies inwards. */
  reach: Range;
  /** The angle of the fan around `heading`, in radians. A full circle when left out. */
  spread?: number;
  /** How far from the middle the blocks start. In the middle when left out. */
  radius?: number;
  /** Whether they start on the edge of that circle, evenly spaced, and not all over it. */
  ring?: boolean;
  /** How high above the ground they start. */
  height?: number;
  /** How high they jump before they fall to the ground. */
  jump?: Range;
  /** They float up by this much instead of falling to the ground. [0, 0] keeps the height. */
  rise?: Range;
  /**
   * `ground` is below everyone, like all that lasts. `air` is above monsters and players, so only
   * for a short moment. Both are below the projectiles of monsters.
   */
  layer: 'ground' | 'air';
}

export interface BurstOptions {
  /** Where the fan points in the world, in radians. */
  heading?: number;
  /** Instead of the height of the burst. */
  height?: number;
  /** Instead of the colours of the burst. */
  colours?: readonly string[];
  /** How big what bursts is, 1 for a regular monster. Multiplies the count and the distances. */
  scale?: number;
}

/** One block, with everything that chance decides about it. */
export interface Mote {
  /** Where it starts, from the middle of the burst. */
  from: Vector;
  /** How far it flies along the ground. */
  flight: Vector;
  height: number;
  jump: number;
  /** Null when it falls to the ground. */
  rise: number | null;
  seconds: number;
  size: number;
  colour: string;
  fade: string;
}

/** The part of its life after which a block is smaller, half transparent and has its last colour. */
const FADING = 0.65;
const SMALLEST = 2;

/** The blocks of a burst. The same seed always gives the same ones. */
export function motesOf(burst: Burst, seed: number, options: BurstOptions = {}): Mote[] {
  const { size, fade, radius = 0, spread, jump = [0, 0], rise } = burst;
  const { heading = 0, height = burst.height ?? 0, colours = burst.colours, scale = 1 } = options;
  const count = Math.round(burst.count * scale);
  return Array.from({ length: count }, (_, i) => {
    const random = (n: number) => (hash(seed * 64 + i, n) % 1000) / 1000;
    const between = ([from, to]: Range, n: number) => from + (to - from) * random(n);
    // Each has its own part of the fan, so that it is never empty on one side.
    const part = (i + random(1)) / count;
    const angle =
      spread === undefined ? heading + part * 2 * Math.PI : heading + (part - 0.5) * spread;
    const direction = { x: Math.cos(angle), y: Math.sin(angle) };
    const away = radius * scale * (burst.ring ? 1 : Math.sqrt(random(2)));
    const reach = between(burst.reach, 3) * scale;
    const colour = colours[Math.floor(random(4) * colours.length)] ?? '#ffffff';
    return {
      from: { x: direction.x * away, y: direction.y * away },
      flight: { x: direction.x * reach, y: direction.y * reach },
      height,
      jump: between(jump, 5) * scale,
      rise: rise ? between(rise, 6) * scale : null,
      seconds: between(burst.seconds, 7),
      size,
      colour,
      fade: fade ?? colour,
    };
  });
}

/** Where a block is at this age, from the middle of the burst, and what it looks like. */
export function moteAt(mote: Mote, age: number) {
  const part = Math.min(1, age / mote.seconds);
  const { from, flight, jump, rise } = mote;
  const flown = 1 - (1 - part) ** 2;
  const isFading = part > FADING;
  return {
    x: from.x + flight.x * flown,
    y: from.y + flight.y * flown,
    height:
      rise === null
        ? mote.height * (1 - part ** 2) + 4 * jump * part * (1 - part)
        : mote.height + rise * flown,
    size: isFading ? Math.max(SMALLEST, mote.size - 1) : mote.size,
    colour: isFading ? mote.fade : mote.colour,
    alpha: isFading ? 0.5 : 1,
  };
}
