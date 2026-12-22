import { Assets, Spritesheet, type Texture } from 'pixi.js';
import data from './generated/atlas.json';
import imageUrl from './generated/atlas.png';

export type AnimationName = keyof typeof data.animations;

export async function loadAtlas() {
  const texture = await Assets.load<Texture>(imageUrl);
  texture.source.scaleMode = 'nearest';
  const sheet = new Spritesheet(texture, data);
  await sheet.parse();
  /** Returns the frames of an animation. A typo in the name is a compile error. */
  return (name: AnimationName): Texture[] => sheet.animations[name] as Texture[];
}

/** Draws one frame on a canvas of its own size, for the screens made of HTML. */
export function spriteCanvas(name: AnimationName): HTMLCanvasElement {
  const key = data.animations[name][0] as keyof typeof data.frames;
  const { x, y, w, h } = data.frames[key].frame;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const image = new Image();
  image.onload = () => canvas.getContext('2d')?.drawImage(image, x, y, w, h, 0, 0, w, h);
  image.src = imageUrl;
  return canvas;
}
