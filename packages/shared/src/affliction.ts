/** What some projectiles of bosses do to the player they hit, see docs/GDD.md. */
export type Affliction = 'chill' | 'snare' | 'burn' | 'drain' | 'dread';

/** In the order of their numbers on the wire, where 0 means none. */
export const AFFLICTIONS: readonly Affliction[] = ['chill', 'snare', 'burn', 'drain', 'dread'];

interface AfflictionData {
  /** Shown below the player. */
  name: string;
  seconds: number;
  /** The multiplier of the speed. Below zero the player walks the other way. */
  speed?: number;
  /** The part of the full HP lost each second. Defence does not help. */
  damage?: number;
  /** The part of the full mana lost at once. */
  mana?: number;
  /**
   * Seconds after the end during which the same affliction does nothing, so that nobody is held
   * for good.
   */
  immunity: number;
}

export const AFFLICTION_DATA: Record<Affliction, AfflictionData> = {
  chill: { name: 'Chilled', seconds: 2, speed: 0.65, immunity: 0 },
  snare: { name: 'Snared', seconds: 0.6, speed: 0, immunity: 2.5 },
  burn: { name: 'Burning', seconds: 3, damage: 0.025, immunity: 0 },
  drain: { name: 'Drained', seconds: 1.5, mana: 0.2, immunity: 0 },
  dread: { name: 'Dread', seconds: 1.2, speed: -0.8, immunity: 3 },
};
