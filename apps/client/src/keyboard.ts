import type { Vector } from '@damn/shared';
import type { Action, Keys } from './settings.js';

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

/** Calls `onPress` once for each press of the key of an action, as set by the player. */
export function listenToAction(action: Action, keys: () => Keys, onPress: () => void) {
  window.addEventListener('keydown', ({ code, repeat, ctrlKey, metaKey, altKey }) => {
    // With these it is a shortcut of the browser, such as Ctrl+R.
    if (repeat || ctrlKey || metaKey || altKey) return;
    if (code === keys()[action]) onPress();
  });
}
