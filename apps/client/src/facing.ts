import type { MonsterName } from '@damn/shared';

/** Which way a picture is drawn. Every other monster looks to the right, or straight ahead. */
const DRAWN_LEFT: ReadonlySet<MonsterName> = new Set<MonsterName>(['treasurer']);
/** Slower than this across the screen, in tiles per second, nobody turns. */
const MIN_SPEED = 0.15;
/** How long a monster looks one way at least, in seconds, so that it never flickers. */
const MIN_SECONDS = 0.2;
/** How long after an attack a monster keeps looking at its target, wherever it walks. */
export const WATCH_SECONDS = 1;

/** Which way a monster looks on the screen. */
export interface Facing {
  side: 'left' | 'right';
  /** When it last turned. */
  turned: number;
}

/** Everyone looks the way they are drawn until they have a reason to turn. */
export const facingOf = (name: MonsterName): Facing => ({
  side: DRAWN_LEFT.has(name) ? 'left' : 'right',
  turned: -Infinity,
});

/**
 * Where a monster looks now: at its target, which is `target` tiles to the right of it on the
 * screen, or without one where it walks, at `speed` tiles per second to the right.
 */
export function turn(facing: Facing, target: number | null, speed: number, time: number): Facing {
  const towards = target ?? (Math.abs(speed) < MIN_SPEED ? 0 : speed);
  const side = towards < 0 ? 'left' : 'right';
  if (towards === 0 || side === facing.side || time - facing.turned < MIN_SECONDS) return facing;
  return { side, turned: time };
}

/** The horizontal scale of its picture: 1 as it is drawn, or -1 for its mirror image. */
export const mirrorOf = (name: MonsterName, { side }: Facing) =>
  side === facingOf(name).side ? 1 : -1;
