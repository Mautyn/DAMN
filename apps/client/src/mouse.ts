import type { Vector } from '@damn/shared';

export interface Aim extends Vector {
  /** Whether the left button is held. */
  held: boolean;
}

/** Returns a function that tells where the mouse is, in pixels of the page. */
export function listenToAim(canvas: HTMLElement): () => Aim {
  let aim: Aim = { x: 0, y: 0, held: false };

  window.addEventListener('mousemove', ({ clientX: x, clientY: y }) => {
    aim = { ...aim, x, y };
  });
  // Only on the canvas, so that clicking a button does not shoot.
  canvas.addEventListener('mousedown', ({ button, clientX: x, clientY: y }) => {
    if (button === 0) aim = { x, y, held: true };
  });
  const release = () => (aim = { ...aim, held: false });
  window.addEventListener('mouseup', ({ button }) => button === 0 && release());
  // Releasing the button in another window is never reported here.
  window.addEventListener('blur', release);

  return () => aim;
}
