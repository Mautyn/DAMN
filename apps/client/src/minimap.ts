import type { Vector } from '@damn/shared';
import { context, type MapPicture } from './mapPicture.js';
import { listenToWheel } from './mouse.js';
import { el } from './ui/components.js';

/** In art pixels. Low screens have room for less height, see `.minimap`. */
const SIZE = { width: 79, height: 41 };
/** How many tiles one pixel can show, from near to far. */
const SCALES = [1, 2, 4, 8];

/** The map around the player. The wheel moves it away, and a click opens the big one. */
export function createMinimap(picture: MapPicture, onOpen: () => void) {
  const canvas = el('canvas', 'minimap');
  canvas.role = 'button';
  canvas.ariaLabel = 'Map';
  const paint = picture.painter(context(canvas, SIZE.width, SIZE.height));
  let zoom = 0;

  canvas.addEventListener('click', onOpen);
  listenToWheel(canvas, (step) => {
    zoom = Math.max(0, Math.min(SCALES.length - 1, zoom + step));
  });
  new ResizeObserver(() => {
    if (canvas.clientWidth === 0) return;
    const height = Math.round((canvas.clientHeight / canvas.clientWidth) * SIZE.width);
    // Setting it clears the canvas, and a frame of another height is drawn again.
    if (canvas.height !== height) canvas.height = height;
  }).observe(canvas);

  return {
    root: canvas,
    /** `centre` is where the player is, or null before that is known. */
    update(centre: Vector | null, angle: number) {
      if (!centre) return;
      const scale = SCALES[zoom] ?? 1;
      paint({ width: SIZE.width, height: canvas.height, centre, scale }, centre, angle);
    },
  };
}
