import { Assets, Spritesheet, type Texture } from 'pixi.js';
import data from './generated/atlas.json';
import imageUrl from './generated/atlas.png';

export type AnimationName = keyof typeof data.animations;

export async function loadAtlas() {
  const texture = await Assets.load<Texture>(imageUrl);
  texture.source.scaleMode = 'nearest';
  const sheet = new Spritesheet(texture, data);
  await sheet.parse();
  /** Zwraca klatki animacji. Literówka w nazwie jest błędem kompilacji. */
  return (name: AnimationName): Texture[] => sheet.animations[name] as Texture[];
}
