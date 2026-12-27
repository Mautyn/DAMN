import { Sprite, Texture, type Container } from 'pixi.js';

/** Of the palette. The reserved colours belong to the projectiles of monsters. */
export const OUTLINE_COLOUR = '#e0dac8';
const RIM_ALPHA = 0.6;
const SILHOUETTE_ALPHA = 0.45;

/** The pixels of a picture that belong to its shape, row by row. The shadow does not. */
export interface Shape {
  width: number;
  height: number;
  solid: readonly boolean[];
}

const isSolid = ({ width, height, solid }: Shape, x: number, y: number) =>
  x >= 0 && y >= 0 && x < width && y < height && !!solid[y * width + x];

function draw(width: number, height: number, at: (x: number, y: number) => boolean): Shape {
  const solid = Array.from({ length: width * height }, (_, i) =>
    at(i % width, Math.floor(i / width)),
  );
  return { width, height, solid };
}

/** The line around a shape, one pixel wide. It is one pixel larger on every side. */
export const rimOf = (shape: Shape) =>
  draw(shape.width + 2, shape.height + 2, (x, y) => {
    const isPart = (dx: number, dy: number) => isSolid(shape, x - 1 + dx, y - 1 + dy);
    return !isPart(0, 0) && (isPart(1, 0) || isPart(-1, 0) || isPart(0, 1) || isPart(0, -1));
  });

/** Something in front of the hero, and where its picture starts in that of the hero. */
interface Cover {
  shape: Shape;
  x: number;
  y: number;
}

/** What is left of a shape behind these covers, as seen on the screen. */
export const hiddenPart = (shape: Shape, isMirrored: boolean, covers: readonly Cover[]) =>
  draw(
    shape.width,
    shape.height,
    (x, y) =>
      isSolid(shape, isMirrored ? shape.width - 1 - x : x, y) &&
      covers.some((cover) => isSolid(cover.shape, x - cover.x, y - cover.y)),
  );

/** Reads the shapes of pictures, each of them once. */
function createShapeReader() {
  const known = new Map<Texture, Shape>();
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas 2D is not available');

  return (picture: Texture) => {
    let shape = known.get(picture);
    if (!shape) {
      const { x, y, width, height } = picture.frame;
      Object.assign(canvas, { width, height });
      const sheet = picture.source.resource as CanvasImageSource;
      context.drawImage(sheet, x, y, width, height, 0, 0, width, height);
      const { data } = context.getImageData(0, 0, width, height);
      shape = draw(width, height, (px, py) => data[(py * width + px) * 4 + 3] === 255);
      known.set(picture, shape);
    }
    return shape;
  };
}

/** Paints a shape white, so that a tint can give it any colour. */
function paint(canvas: HTMLCanvasElement, { width, height, solid }: Shape) {
  // This clears it too.
  Object.assign(canvas, { width, height });
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  context.fillStyle = '#fff';
  solid.forEach((isPart, i) => {
    if (isPart) context.fillRect(i % width, Math.floor(i / width), 1, 1);
  });
}

function createPicture(shape: Shape) {
  const canvas = document.createElement('canvas');
  paint(canvas, shape);
  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'nearest';
  return { canvas, texture };
}

/**
 * Keeps the player's own character easy to find: a thin pale rim around it, and its silhouette
 * wherever something stands in front of it. The rim goes among those who stand on the ground,
 * right behind the character, and the silhouette above them all.
 */
export function createHeroOutline(standing: Container, above: Container) {
  const shapeOf = createShapeReader();
  const rims = new Map<Texture, Texture>();
  const add = (parent: Container, alpha: number) => {
    const sprite = parent.addChild(new Sprite());
    sprite.anchor.set(0.5, 1);
    sprite.tint = OUTLINE_COLOUR;
    sprite.alpha = alpha;
    sprite.visible = false;
    return sprite;
  };
  const rim = add(standing, RIM_ALPHA);
  const silhouette = add(above, SILHOUETTE_ALPHA);
  let hidden: ReturnType<typeof createPicture> | null = null;
  let hasRim = true;
  /** What the silhouette shows, because it rarely changes from one frame to the next. */
  let shown = '';

  function rimAround(picture: Texture) {
    let texture = rims.get(picture);
    if (!texture) rims.set(picture, (texture = createPicture(rimOf(shapeOf(picture))).texture));
    return texture;
  }

  return {
    showRim(isOn: boolean) {
      hasRim = isOn;
    },
    /**
     * `root` stands where the character does and `sprite` is its picture inside. `coversOf` finds
     * the objects in front of a rectangle of the screen.
     */
    update(
      root: Container,
      sprite: Sprite,
      coversOf: (left: number, top: number, right: number, bottom: number) => readonly Sprite[],
    ) {
      const { texture } = sprite;
      const x = root.position.x + sprite.position.x;
      const y = root.position.y + sprite.position.y;
      rim.visible = hasRim;
      rim.texture = rimAround(texture);
      rim.position.set(x, y + 1);
      rim.scale.x = sprite.scale.x;
      rim.alpha = RIM_ALPHA * sprite.alpha;
      rim.zIndex = root.zIndex - 0.001;

      const { width, height } = texture;
      const left = x - width / 2;
      const top = y - height;
      const covers = coversOf(left, top, left + width, y).map((cover) => ({
        picture: cover.texture,
        x: Math.round(cover.position.x - cover.texture.width / 2 - left),
        y: Math.round(cover.position.y - cover.texture.height - top),
      }));
      silhouette.visible = covers.length > 0;
      if (covers.length === 0) return;
      silhouette.position.set(x, y);
      silhouette.alpha = SILHOUETTE_ALPHA * sprite.alpha;
      const isMirrored = sprite.scale.x < 0;
      const now = [
        texture.uid,
        isMirrored,
        ...covers.flatMap((cover) => [cover.picture.uid, cover.x, cover.y]),
      ].join();
      if (now === shown) return;
      shown = now;
      const part = hiddenPart(
        shapeOf(texture),
        isMirrored,
        covers.map((cover) => ({ shape: shapeOf(cover.picture), x: cover.x, y: cover.y })),
      );
      if (hidden?.canvas.width === part.width && hidden.canvas.height === part.height) {
        paint(hidden.canvas, part);
        hidden.texture.source.update();
      } else {
        hidden?.texture.destroy(true);
        hidden = createPicture(part);
        silhouette.texture = hidden.texture;
      }
    },
  };
}
