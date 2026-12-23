import type { ClassId, Dye } from '@damn/shared';
import { Texture } from 'pixi.js';

/** Dark, middle and light. All of them are from the palette. */
type Shades = readonly [dark: string, middle: string, light: string];

/** The colours of the clothes in the pictures of each class. A dye replaces them and no others. */
const CLOTHES: Record<ClassId, Partial<Record<'dark' | 'middle' | 'light', string>>> = {
  warrior: { dark: '#420f1a', middle: '#881f2a' },
  welldigger: { dark: '#15203a', middle: '#264763' },
  archer: { middle: '#526a3c', light: '#8f9c4c' },
  shade: { dark: '#2f2b3a', middle: '#4b4859', light: '#77758a' },
  mage: { dark: '#311b48', middle: '#5b3479', light: '#9863b3' },
  herbalist: { middle: '#adaebb', light: '#e0dac8' },
};

const WELL: Shades = ['#264763', '#40748c', '#78b6ba'];
const PLUM: Shades = ['#311b48', '#5b3479', '#9863b3'];
/** What each dye looks like. One with more than one set of shades changes all the time. */
const SHADES: Record<Dye, readonly Shades[]> = {
  moss: [['#324a35', '#526a3c', '#8f9c4c']],
  rowan: [['#420f1a', '#881f2a', '#b8452e']],
  well: [WELL],
  amber: [['#714a34', '#d0772b', '#e0ae3e']],
  plum: [PLUM],
  bone: [['#77758a', '#adaebb', '#e0dac8']],
  curse: [WELL, ['#15203a', '#264763', '#40748c'], PLUM, ['#15203a', '#5b3479', '#40748c']],
};
const STEP_SECONDS = 0.45;

const shadesAt = (dye: Dye, time: number) => {
  const list = SHADES[dye];
  const step = Math.floor(time / STEP_SECONDS) % list.length;
  return { step, shades: list[step] as Shades };
};

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

/** The colours of a class that a dye replaces, and with what. */
export function replacements(classId: ClassId, dye: Dye, time = 0) {
  const { dark, middle, light } = CLOTHES[classId];
  const { shades } = shadesAt(dye, time);
  return [dark, middle, light].flatMap((from, i) => (from ? [[from, shades[i] as string]] : []));
}

/** Whether the clothes of this class have these colours anyway. */
export const isUsual = (classId: ClassId, dye: Dye) =>
  replacements(classId, dye).every(([from, to]) => from === to);

/** Paints one picture from the atlas, in the usual colours without a dye. */
export function paint(picture: Texture, classId: ClassId, dye: Dye | null, time = 0) {
  const { x, y, width, height } = picture.frame;
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  const sheet = picture.source.resource as CanvasImageSource;
  context.drawImage(sheet, x, y, width, height, 0, 0, width, height);
  if (!dye) return canvas;
  const colours = replacements(classId, dye, time).map(([from = '', to = '']) => ({
    from: rgb(from),
    to: rgb(to),
  }));
  const image = context.getImageData(0, 0, width, height);
  for (let i = 0; i < image.data.length; i += 4) {
    const found = colours.find(({ from }) => from.every((value, c) => image.data[i + c] === value));
    if (found) image.data.set(found.to, i);
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

/** Gives the picture of a player in the clothes it wears. Every picture is painted only once. */
export function createDresser() {
  const dressed = new Map<Texture, Map<string, Texture>>();
  return (picture: Texture, classId: ClassId, dye: Dye | null, time: number): Texture => {
    if (!dye) return picture;
    let versions = dressed.get(picture);
    if (!versions) dressed.set(picture, (versions = new Map<string, Texture>()));
    const key = `${dye}-${shadesAt(dye, time).step}`;
    let version = versions.get(key);
    if (!version) {
      version = Texture.from(paint(picture, classId, dye, time));
      version.source.scaleMode = 'nearest';
      versions.set(key, version);
    }
    return version;
  };
}
export type Dresser = ReturnType<typeof createDresser>;
