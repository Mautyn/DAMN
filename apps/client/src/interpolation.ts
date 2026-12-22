import { TICKS_PER_SECOND, type EntityState, type Snapshot } from '@damn/shared';

/** Others are drawn this many ticks in the past, so that the next snapshot is usually here. */
const DELAY_TICKS = 2;
/** When the clock is off by more, it jumps instead of adjusting. */
const MAX_DRIFT_TICKS = 10;
/** The part of the clock's error fixed by each snapshot. Low, because arrival times are uneven. */
const CLOCK_ADJUSTMENT = 0.1;

export interface MovingEntity extends EntityState {
  /** Movement since the previous snapshot. */
  dx: number;
  dy: number;
}

interface Frame {
  tick: number;
  entities: Map<number, EntityState>;
}

/** Draws other players smoothly between the snapshots, which come 20 times per second. */
export function createInterpolation() {
  let frames: Frame[] = [];
  /** The moment being drawn, in server ticks. */
  let clock = 0;

  return {
    receive({ tick, entities }: Snapshot) {
      const error = tick - DELAY_TICKS - clock;
      if (frames.length === 0 || Math.abs(error) > MAX_DRIFT_TICKS) clock = tick - DELAY_TICKS;
      else clock += error * CLOCK_ADJUSTMENT;
      frames.push({ tick, entities: new Map(entities.map((entity) => [entity.id, entity])) });
      // Only the last frame before the clock is still needed.
      const used = frames.findLastIndex((frame) => frame.tick <= clock);
      if (used > 0) frames = frames.slice(used);
    },

    /** How long ago a server tick was, at the moment being drawn. Below zero it is yet to come. */
    secondsSince: (tick: number) => (clock - tick) / TICKS_PER_SECOND,

    /** Advances by a frame and returns everything to draw. */
    update(seconds: number): MovingEntity[] {
      clock += seconds * TICKS_PER_SECOND;
      const last = frames.at(-1);
      if (!last) return [];
      const next = frames.find((frame) => frame.tick > clock) ?? last;
      const before = frames.findLast((frame) => frame.tick <= clock) ?? next;
      const progress = next === before ? 1 : (clock - before.tick) / (next.tick - before.tick);
      return [...next.entities.values()].map((entity) => {
        const { id, x, y } = entity;
        const from = before.entities.get(id) ?? { x, y };
        const dx = x - from.x;
        const dy = y - from.y;
        return { ...entity, x: from.x + dx * progress, y: from.y + dy * progress, dx, dy };
      });
    },
  };
}
