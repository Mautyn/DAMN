import type { Vector } from '@damn/shared';

/** Returns a function that tells the direction held on WASD. Keys are matched by position. */
export function listenToMovement(): () => Vector {
  const held = new Set<string>();
  const axis = (negative: string, positive: string) =>
    Number(held.has(positive)) - Number(held.has(negative));

  window.addEventListener('keydown', ({ code }) => held.add(code));
  window.addEventListener('keyup', ({ code }) => held.delete(code));
  // Releasing a key in another window is never reported here.
  window.addEventListener('blur', () => held.clear());

  return () => ({ x: axis('KeyA', 'KeyD'), y: axis('KeyW', 'KeyS') });
}
