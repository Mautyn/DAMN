import type { Vector } from '@damn/shared';
import type { Action, Keys } from './settings.js';

/** The codes of all keys held right now. */
function listenToKeys(): ReadonlySet<string> {
  const held = new Set<string>();
  window.addEventListener('keydown', ({ code }) => held.add(code));
  window.addEventListener('keyup', ({ code }) => held.delete(code));
  // Releasing a key in another window is never reported here.
  window.addEventListener('blur', () => held.clear());
  return held;
}

/** Returns a function that tells the direction held on the movement keys, as set by the player. */
export function listenToMovement(keys: () => Keys): () => Vector {
  const held = listenToKeys();
  const axis = (negative: string, positive: string) =>
    Number(held.has(positive)) - Number(held.has(negative));

  return () => {
    const { up, left, down, right } = keys();
    return { x: axis(left, right), y: axis(up, down) };
  };
}

/** Returns a function that tells which way the camera turns: -1 is left and 1 is right. */
export function listenToRotation(keys: () => Keys): () => number {
  const held = listenToKeys();
  return () => Number(held.has(keys().rotateRight)) - Number(held.has(keys().rotateLeft));
}

/** Returns a function that tells whether the key of an action is held, as set by the player. */
export function listenToHeld(action: Action, keys: () => Keys): () => boolean {
  const held = listenToKeys();
  return () => held.has(keys()[action]);
}

/**
 * Calls `onPress` once for each press of Tab, with -1 when Shift is held and 1 otherwise. While
 * `isActive`, the key no longer moves between the controls of the page.
 */
export function listenToTab(isActive: () => boolean, onPress: (step: number) => void) {
  window.addEventListener('keydown', (event) => {
    const { code, repeat, shiftKey, ctrlKey, metaKey, altKey } = event;
    if (code !== 'Tab' || ctrlKey || metaKey || altKey || !isActive()) return;
    event.preventDefault();
    if (!repeat) onPress(shiftKey ? -1 : 1);
  });
}

/** Calls `onPress` once for each press of the key of an action, as set by the player. */
export function listenToAction(action: Action, keys: () => Keys, onPress: () => void) {
  window.addEventListener('keydown', ({ code, repeat, ctrlKey, metaKey, altKey }) => {
    // With these it is a shortcut of the browser, such as Ctrl+R.
    if (repeat || ctrlKey || metaKey || altKey) return;
    if (code === keys()[action]) onPress();
  });
}
