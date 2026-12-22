import type { Vector } from '@damn/shared';
import type { Action, Keys } from './settings.js';

/** Tells which keys are held, as set by the player. */
export function listenToKeys(keys: () => Keys) {
  const held = new Set<string>();
  const axis = (negative: string, positive: string) =>
    Number(held.has(positive)) - Number(held.has(negative));

  window.addEventListener('keydown', ({ code }) => held.add(code));
  window.addEventListener('keyup', ({ code }) => held.delete(code));
  // Releasing a key in another window is never reported here.
  window.addEventListener('blur', () => held.clear());

  return {
    /** The direction held on the movement keys. */
    direction(): Vector {
      const { up, left, down, right } = keys();
      return { x: axis(left, right), y: axis(up, down) };
    },
    isHeld: (action: Action) => held.has(keys()[action]),
  };
}
