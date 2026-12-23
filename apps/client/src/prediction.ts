import { TICKS_PER_SECOND, stride, type Snapshot, type TileMap, type Vector } from '@damn/shared';

const STEP_SECONDS = 1 / TICKS_PER_SECOND;
/** A longer pause, such as a hidden tab, is not walked off afterwards. */
const MAX_FRAME_SECONDS = 0.25;
/** Without an answer from the server for this many steps the player stops. */
const MAX_PENDING_STEPS = 2 * TICKS_PER_SECOND;
/** How quickly a correction fades: after this time about a third of it is left. */
const CORRECTION_SECONDS = 0.1;
/** Farther corrections are shown at once, in tiles. A leap or a blink is shorter and looks like a dash. */
const MAX_SMOOTHED_DISTANCE = 5;

/**
 * Moves the player's own character without waiting for the server. It takes the same steps the
 * server will, and when an answer disagrees it repeats the unanswered steps from there.
 */
export function createPrediction(
  map: TileMap,
  start: Snapshot,
  /** In tiles per second. It changes with the level. */
  speed: () => number,
) {
  let acknowledged = start.steps;
  const pending: Vector[] = [];
  let current: Vector = { x: start.x, y: start.y };
  /** Where the last step began. The character is drawn between the two. */
  let previous = current;
  /** Time since the last step. */
  let elapsed = STEP_SECONDS;
  /** What is left of past corrections, added to the drawn position. */
  let correction: Vector = { x: 0, y: 0 };

  return {
    /** Where the character really is, without smoothing. The server shoots from here. */
    position: () => current,

    receive({ steps, x, y }: Snapshot) {
      pending.splice(0, steps - acknowledged);
      acknowledged = steps;
      const position = pending.reduce((from, step) => stride(map, from, step, speed()), { x, y });
      const dx = current.x - position.x;
      const dy = current.y - position.y;
      if (dx === 0 && dy === 0) return;
      previous = { x: previous.x - dx, y: previous.y - dy };
      current = position;
      correction = { x: correction.x + dx, y: correction.y + dy };
      if (Math.hypot(correction.x, correction.y) > MAX_SMOOTHED_DISTANCE)
        correction = { x: 0, y: 0 };
    },

    /** Advances by a frame, calling `send` for each step taken. Returns the position to draw. */
    update(seconds: number, direction: Vector, send: (direction: Vector) => void): Vector {
      const walking = direction.x !== 0 || direction.y !== 0;
      elapsed += Math.min(seconds, MAX_FRAME_SECONDS);
      while (walking && elapsed >= STEP_SECONDS && pending.length < MAX_PENDING_STEPS) {
        elapsed -= STEP_SECONDS;
        previous = current;
        current = stride(map, current, direction, speed());
        pending.push(direction);
        send(direction);
      }
      // While standing at most one step is saved, so that the next key press works at once.
      elapsed = Math.min(elapsed, STEP_SECONDS);

      const fade = Math.exp(-seconds / CORRECTION_SECONDS);
      correction = { x: correction.x * fade, y: correction.y * fade };
      const progress = elapsed / STEP_SECONDS;
      return {
        x: previous.x + (current.x - previous.x) * progress + correction.x,
        y: previous.y + (current.y - previous.y) * progress + correction.y,
      };
    },
  };
}
