import type { Vector } from './movement.js';

/** The stages of a well that overflows in the Outlands, one after another. See docs/GDD.md. */
export const OverflowStage = {
  /** The ground trembles, and the place where the well will open can be seen. */
  rumble: 0,
  first: 1,
  second: 2,
  third: 3,
  /** Its miniboss has climbed out. */
  boss: 4,
  /** The miniboss is dead, and a chest stands where the well was. */
  chest: 5,
} as const;
export type OverflowStage = (typeof OverflowStage)[keyof typeof OverflowStage];

/** How many waves come before the miniboss. */
export const OVERFLOW_WAVES = 3;

/** A well near the player that overflows. The position is its middle. */
export interface OverflowState extends Vector {
  stage: OverflowStage;
}
