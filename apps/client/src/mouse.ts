import type { Vector } from '@damn/shared';

export interface Aim extends Vector {
  /** Whether the left button is held. */
  held: boolean;
}

/** How far a wheel turns for one step. A notch of a mouse is about 100, a touchpad sends less. */
const WHEEL_STEP = 50;

/** Calls `onStep` with 1 when the wheel turns down over an element, which means farther, or -1. */
export function listenToWheel(
  element: HTMLElement,
  onStep: (step: number, event: WheelEvent) => void,
) {
  let turned = 0;
  element.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      // Some browsers count in lines and not in pixels.
      turned += event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? event.deltaY : event.deltaY * 40;
      if (Math.abs(turned) < WHEEL_STEP) return;
      onStep(Math.sign(turned), event);
      turned = 0;
    },
    { passive: false },
  );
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
