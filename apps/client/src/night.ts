import { Texture } from 'pixi.js';

type Colour = readonly [red: number, green: number, blue: number];

const NIGHT: Colour = [8, 7, 12];
const STEPS = 6;
/** How much wider than high the light on the ground is, because the ground is seen at an angle. */
const FLATTENING = 1.3;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** In art pixels. Up to `radius` it is fully lit and `fade` pixels farther it is night. */
export interface Light {
  x: number;
  y: number;
  radius: number;
  fade: number;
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

  return paint(NIGHT, max, depth, width, height);
}

/**
 * Coloured light, or anything else that fades out around a point in the same dithered steps. The
 * texture has the point in its middle. `max` is how much it covers there, 0 to 1.
 */
export function createGlow(
  { radius, fade }: Pick<Light, 'radius' | 'fade'>,
  colour: Colour,
  max: number,
) {
  const width = 2 * (radius + fade);
  const height = 2 * Math.ceil((radius + fade) / FLATTENING);
  const strength = Float32Array.from({ length: width * height }, (_, i) => {
    const x = (i % width) + 0.5 - width / 2;
    const y = Math.floor(i / width) + 0.5 - height / 2;
    const distance = Math.hypot(x, y * FLATTENING);
    return Math.min(1, Math.max(0, 1 - (distance - radius) / fade));
  });
  return paint(colour, max, strength, width, height);
}

/** Covers each pixel with a colour as much as `strength` says, 0 to 1, in dithered steps. */
function paint(
  [r, g, b]: Colour,
  max: number,
  strength: Float32Array,
  width: number,
  height: number,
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
    const threshold = ((BAYER[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;
    const step = Math.min(STEPS, Math.floor((strength[i] ?? 0) * STEPS + threshold));
    pixels[i] = shades[step] ?? 0;
  }
  context.putImageData(image, 0, 0);
  const texture = Texture.from(canvas, true);
  texture.source.scaleMode = 'nearest';
  return texture;
}
