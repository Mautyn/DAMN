import { Texture } from 'pixi.js';

/** How a character shows that it was hit: it is covered with one colour for a moment and jerks. */
interface Flash {
  /** Of the palette. The reserved colours belong to the projectiles of monsters. */
  colour: string;
  /** How much of the character the colour covers, step by step. */
  steps: readonly number[];
  /** How long each step takes. */
  stepSeconds: number;
}

/** Pale and short, because it follows every hit of the player. */
export const MONSTER_FLASH: Flash = { colour: '#e0dac8', steps: [0.6, 0.3], stepSeconds: 0.06 };
/** Red and blinking, because the player has to notice it while watching the monsters. */
export const PLAYER_FLASH: Flash = {
  colour: '#b8452e',
  steps: [0.8, 0.8, 0, 0.5, 0.5],
  stepSeconds: 0.06,
};
/** How far a character jerks, in art pixels. */
const JERK = 1;

/** The cover and the shift of a character this long after a hit, or null when it is over. */
export function flashAt({ steps, stepSeconds }: Flash, age: number) {
  const step = Math.floor(age / stepSeconds);
  const alpha = steps[step];
  return alpha === undefined ? null : { alpha, shift: step === 0 ? JERK : 0 };
}

/**
 * When the flash shown now started, after another hit at `time`. The one under way ends first, so
 * that quick hits blink instead of covering the character all the time.
 */
export const flashStart = (flash: Flash, started: number, time: number) =>
  flashAt(flash, time - started) ? started : time;

/** How a monster takes a hit of the player: it is thrown back, stops for a moment and recovers. */
const RECOIL = {
  /** How far it is thrown, in art pixels. */
  pixels: 3,
  stopSeconds: 0.05,
  /** All of it, as long as the flash. */
  seconds: 0.12,
};
/** How long the picture of a dying monster stands still before it bursts. */
export const LAST_STAND_SECONDS = 0.08;

/**
 * What a hit still does to a monster this long after it, or null when it is over. Only its picture
 * is held: the world goes on, because others play in it too.
 */
export function recoilAt(age: number) {
  const { pixels, stopSeconds, seconds } = RECOIL;
  if (age >= seconds) return null;
  const isStopped = age < stopSeconds;
  /** How much of the way back to where it really is by now is left. */
  const left = isStopped ? 1 : (seconds - age) / (seconds - stopSeconds);
  return { isStopped, left, shift: Math.round(pixels * left) };
}

/** Makes white shapes of pictures. A tint can only darken a picture, but colours these freely. */
export function createShapes() {
  const sheets = new Map<Texture['source'], Texture['source']>();
  const shapes = new Map<Texture, Texture>();

  /** Repaints the whole atlas once, because the pictures in it are many and small. */
  function whiten(source: Texture['source']) {
    const canvas = document.createElement('canvas');
    canvas.width = source.pixelWidth;
    canvas.height = source.pixelHeight;
    const context = canvas.getContext('2d') as CanvasRenderingContext2D;
    context.drawImage(source.resource as CanvasImageSource, 0, 0);
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    // The shadow under the feet is half transparent and does not belong to the shape.
    for (let i = 0; i < image.data.length; i += 4)
      image.data.fill(image.data[i + 3] === 255 ? 255 : 0, i, i + 4);
    context.putImageData(image, 0, 0);
    const { source: sheet } = Texture.from(canvas);
    sheet.scaleMode = 'nearest';
    return sheet;
  }

  return (picture: Texture) => {
    let shape = shapes.get(picture);
    if (!shape) {
      const { source, frame } = picture;
      let sheet = sheets.get(source);
      if (!sheet) sheets.set(source, (sheet = whiten(source)));
      shapes.set(picture, (shape = new Texture({ source: sheet, frame: frame.clone() })));
    }
    return shape;
  };
}
