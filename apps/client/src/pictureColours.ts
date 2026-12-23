import type { Texture } from 'pixi.js';

/** Colours darker than this are outlines and shadows, which nobody would see flying. */
const DARKEST = 60;
const MOST = 3;

const brightness = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b;

/** The most common colours of a picture, from its pixels, 4 bytes each. */
export function commonColours(pixels: ArrayLike<number>): string[] {
  const counts = new Map<string, { count: number; light: number }>();
  for (let i = 0; i < pixels.length; i += 4) {
    const [r = 0, g = 0, b = 0, alpha] = [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]];
    if (alpha !== 255) continue;
    const colour = `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
    const known = counts.get(colour);
    if (known) known.count++;
    else counts.set(colour, { count: 1, light: brightness(r, g, b) });
  }
  const all = [...counts].sort(([, a], [, b]) => b.count - a.count);
  const light = all.filter(([, { light }]) => light >= DARKEST);
  // Something all black still has a colour: its lightest one.
  const lightest = all.toSorted(([, a], [, b]) => b.light - a.light).slice(0, 1);
  return (light.length > 0 ? light.slice(0, MOST) : lightest).map(([colour]) => colour);
}

/** Tells what colours pictures of the atlas have. Reads each of them once. */
export function createPictureColours() {
  const known = new Map<Texture, string[]>();
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas 2D is not available');

  return (picture: Texture) => {
    let colours = known.get(picture);
    if (!colours) {
      const { x, y, width, height } = picture.frame;
      canvas.width = width;
      canvas.height = height;
      const sheet = picture.source.resource as CanvasImageSource;
      context.drawImage(sheet, x, y, width, height, 0, 0, width, height);
      colours = commonColours(context.getImageData(0, 0, width, height).data);
      known.set(picture, colours);
    }
    return colours;
  };
}
