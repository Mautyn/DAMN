import { Texture } from 'pixi.js';

export const COLOUR = [8, 7, 12] as const;
const STEPS = 6;
/** How much wider than high the light on the ground is, because the ground is seen at an angle. */
export const FLATTENING = 1.3;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** What a value between two steps has to exceed at this pixel to take the higher one, 0 to 1. */
export const threshold = (x: number, y: number) => ((BAYER[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;

/** In art pixels. Up to `radius` it is fully lit and `fade` pixels farther it is night. */
export interface Light {
  x: number;
  y: number;
  radius: number;
  fade: number;
}

/**
 * One colour, dithered between nothing and `max`, 0 to 1. `strengthAt` is asked about every pixel
 * and says how much of it to use, 0 to 1.
 */
function dither(
  width: number,
  height: number,
  [r, g, b]: readonly [number, number, number],
  max: number,
  strengthAt: (x: number, y: number) => number,
) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is not available');
  const image = context.createImageData(width, height);
  const pixels = new Uint32Array(image.data.buffer);
  const shades = Array.from({ length: STEPS + 1 }, (_, step) => {
    // Through bytes, because the order of bytes in a number depends on the processor.
    const rgba = Uint8Array.of(r, g, b, (step / STEPS) * max * 255);
    return new Uint32Array(rgba.buffer)[0] ?? 0;
  });
  for (let i = 0; i < pixels.length; i++) {
    const x = i % width;
    const y = (i - x) / width;
    const step = Math.min(STEPS, Math.floor(strengthAt(x, y) * STEPS + threshold(x, y)));
    pixels[i] = shades[step] ?? 0;
  }
  context.putImageData(image, 0, 0);
  const texture = Texture.from(canvas, true);
  texture.source.scaleMode = 'nearest';
  return texture;
}

/**
 * Darkness around the lights, one texture pixel per art pixel. It falls off in dithered steps, so
 * that it stays pixel art. `max` is how much it covers farthest from the lights, 0 to 1.
 */
export function createNight(width: number, height: number, max: number, lights: Light[]) {
  const depth = new Float32Array(width * height).fill(1);
  for (const { x, y, radius, fade } of lights) {
    const reach = radius + fade;
    const top = Math.max(0, Math.floor(y - reach / FLATTENING));
    const bottom = Math.min(height, Math.ceil(y + reach / FLATTENING));
    const left = Math.max(0, Math.floor(x - reach));
    const right = Math.min(width, Math.ceil(x + reach));
    for (let py = top; py < bottom; py++)
      for (let px = left; px < right; px++) {
        const distance = Math.hypot(px - x, (py - y) * FLATTENING);
        const dark = Math.max(0, (distance - radius) / fade);
        const i = py * width + px;
        if (dark < (depth[i] ?? 0)) depth[i] = dark;
      }
  }

  return dither(width, height, COLOUR, max, (x, y) => depth[y * width + x] ?? 0);
}

/**
 * The darkness around one light in the middle, as big as the light reaches. Where a few of them
 * overlap, the brightest one counts, so they are drawn with the blend mode `min`.
 */
export function createLight(max: number, radius: number, fade: number) {
  const reach = radius + fade;
  const height = 2 * Math.ceil(reach / FLATTENING);
  return dither(2 * reach, height, COLOUR, max, (x, y) => {
    const distance = Math.hypot(x + 0.5 - reach, (y + 0.5 - height / 2) * FLATTENING);
    return Math.max(0, Math.min(1, (distance - radius) / fade));
  });
}

/** Coloured light on the ground, strongest up to `radius` and gone `fade` pixels farther. */
export function createGlow(
  colour: readonly [number, number, number],
  max: number,
  radius: number,
  fade: number,
) {
  const reach = radius + fade;
  const height = 2 * Math.ceil(reach / FLATTENING);
  return dither(2 * reach, height, colour, max, (x, y) => {
    const distance = Math.hypot(x + 0.5 - reach, (y + 0.5 - height / 2) * FLATTENING);
    return Math.max(0, Math.min(1, 1 - (distance - radius) / fade));
  });
}
