import type { Vector } from '@damn/shared';
import type { Keys } from './settings.js';

/** Returns a function that tells the direction held on the movement keys, as set by the player. */
export function listenToMovement(keys: () => Keys): () => Vector {
  const held = new Set<string>();
  const axis = (negative: string, positive: string) =>
    Number(held.has(positive)) - Number(held.has(negative));

  window.addEventListener('keydown', ({ code }) => held.add(code));
  window.addEventListener('keyup', ({ code }) => held.delete(code));
  // Releasing a key in another window is never reported here.
  window.addEventListener('blur', () => held.clear());

  return () => {
    const { up, left, down, right } = keys();
    return { x: axis(left, right), y: axis(up, down) };
  };
}
