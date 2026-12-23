import { Texture } from 'pixi.js';
import { FLATTENING, threshold, type Light } from './night.js';

/** Red, green and blue, 0 to 255. */
export type Colour = readonly [number, number, number];

const GLOW_STEPS = 5;

/** A picture painted pixel by pixel, for scenery too big or too changeable for the atlas. */
export class Picture {
  readonly pixels: Uint8ClampedArray<ArrayBuffer>;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.pixels = new Uint8ClampedArray(width * height * 4);
  }

  /** A copy of one frame of the atlas. */
  static of(texture: Texture) {
    const { x, y, width, height } = texture.frame;
    const picture = new Picture(width, height);
    const context = createContext(width, height);
    const image = texture.source.resource as CanvasImageSource;
    context.drawImage(image, x, y, width, height, 0, 0, width, height);
    picture.pixels.set(context.getImageData(0, 0, width, height).data);
    return picture;
  }

  /** Outside the picture everything is transparent. */
  at(x: number, y: number) {
    const i = (y * this.width + x) * 4;
    const [r = 0, g = 0, b = 0, alpha = 0] = this.pixels.subarray(i, i + 4);
    return { colour: [r, g, b] as Colour, alpha: alpha / 255 };
  }

  /** Puts a colour over what is already there. */
  dot(x: number, y: number, colour: Colour, alpha = 1) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (y * this.width + x) * 4;
    const below = ((this.pixels[i + 3] ?? 0) / 255) * (1 - alpha);
    const total = alpha + below;
    if (!total) return;
    colour.forEach((part, channel) => {
      const old = this.pixels[i + channel] ?? 0;
      this.pixels[i + channel] = (part * alpha + old * below) / total;
    });
    this.pixels[i + 3] = total * 255;
  }

  ellipse(left: number, top: number, width: number, height: number, colour: Colour) {
    for (let y = Math.floor(top); y < top + height; y++)
      for (let x = Math.floor(left); x < left + width; x++) {
        const dx = (x + 0.5 - left) / width - 0.5;
        const dy = (y + 0.5 - top) / height - 0.5;
        if (dx * dx + dy * dy <= 0.25) this.dot(x, y, colour);
      }
  }

  /** Draws another picture with its bottom middle here. `paint` may change its pixels. */
  stamp(other: Picture, x: number, y: number, paint = (colour: Colour) => colour) {
    const left = x - Math.floor(other.width / 2);
    const top = y - other.height;
    for (let py = 0; py < other.height; py++)
      for (let px = 0; px < other.width; px++) {
        const { colour, alpha } = other.at(px, py);
        if (alpha) this.dot(left + px, top + py, paint(colour), alpha);
      }
  }

  /** A light that falls off in dithered steps, like the edge of the night. */
  glow({ x, y, radius, fade }: Light, colour: Colour, strength: number) {
    const reach = radius + fade;
    for (let py = Math.floor(y - reach / FLATTENING); py <= y + reach / FLATTENING; py++)
      for (let px = Math.floor(x - reach); px <= x + reach; px++) {
        if (px < 0 || py < 0) continue;
        const distance = Math.hypot(px - x, (py - y) * FLATTENING);
        const light = 1 - Math.max(0, (distance - radius) / fade);
        const step = Math.min(GLOW_STEPS, Math.floor(light * GLOW_STEPS + threshold(px, py)));
        if (step > 0) this.dot(px, py, colour, (step / GLOW_STEPS) * strength);
      }
  }

  toTexture() {
    const context = createContext(this.width, this.height);
    context.putImageData(new ImageData(this.pixels, this.width, this.height), 0, 0);
    const texture = Texture.from(context.canvas, true);
    texture.source.scaleMode = 'nearest';
    return texture;
  }
}

function createContext(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is not available');
  return context;
}
