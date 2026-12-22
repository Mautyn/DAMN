import { Container, Sprite, Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';

const TILE = 16;
const MIN_WIDTH = 320;
const MIN_HEIGHT = 200;
const PLAZA = { left: -4, right: 3, top: -2, bottom: 3 };
/** Farthest first, because insertion order decides what covers what. */
const TREES = [
  [-118, -20],
  [104, -30],
  [-150, 34],
  [142, 26],
  [-100, 76],
  [126, 84],
] as const;
const GRAVES = [
  [-84, 4],
  [92, 12],
  [-128, 58],
  [96, 60],
] as const;
/** Darkness around the lit plaza, in steps, so it stays pixel art. */
const NIGHT = { color: [8, 7, 12], max: 0.72, steps: 6, lightRadius: 60, fade: 150 } as const;

type Frames = (name: AnimationName) => Texture[];

/** Animated start page backdrop, drawn around the centre of the screen. */
export function createStartScene(frames: Frames) {
  const root = new Container();
  const ground = root.addChild(new Container());
  const shadows = root.addChild(new Container());
  const actors = root.addChild(new Container());
  const night = root.addChild(new Sprite());
  night.anchor.set(0.5);
  night.texture = createNight(1, 1);
  const overlay = root.addChild(new Container());

  const add = (parent: Container, name: AnimationName, anchorY = 1) => {
    const sprite = parent.addChild(new Sprite(frames(name)[0]));
    sprite.anchor.set(0.5, anchorY);
    return sprite;
  };
  const animate = (sprite: Sprite, name: AnimationName, frame: number) => {
    const list = frames(name);
    sprite.texture = list[Math.floor(frame) % list.length] as Texture;
  };

  for (const [x, y] of TREES) add(actors, 'objects/dead-tree/idle').position.set(x, y);
  for (const [x, y] of GRAVES) add(actors, 'objects/grave/idle').position.set(x, y);
  const well = add(actors, 'objects/well/idle');
  well.position.set(0, 26);
  const hero = add(actors, 'characters/welldigger/idle-side');
  const monster = add(actors, 'monsters/drowner/idle');
  const heroShadow = add(shadows, 'objects/shadow/idle', 0.5);
  const monsterShadow = add(shadows, 'objects/shadow/idle', 0.5);
  shadows.alpha = 0.5;
  const pick = add(actors, 'projectiles/pickaxe/fly', 0.5);
  // Threats are drawn above the darkness, so they are never dimmed.
  const drop = add(overlay, 'monster-projectiles/droplet/fly', 0.5);

  const logo = add(overlay, 'ui/logo/idle', 0);
  const lamp = add(overlay, 'ui/lantern/unlit');
  let online = false;

  function layGround(width: number, height: number) {
    ground.removeChildren().forEach((child) => child.destroy());
    const columns = Math.ceil(width / 2 / TILE) + 1;
    const rows = Math.ceil(height / 2 / TILE) + 1;
    const tile = (name: AnimationName, variant: number, x: number, y: number) => {
      const list = frames(name);
      const sprite = ground.addChild(new Sprite(list[variant % list.length]));
      sprite.position.set(x * TILE, y * TILE);
    };
    for (let y = -rows; y < rows; y++)
      for (let x = -columns; x < columns; x++) {
        const noise = hash(x, y);
        const { left, right, top, bottom } = PLAZA;
        if (x < left || x > right || y < top || y > bottom) {
          // Bones (the last variant) should be rare.
          tile('tiles/grass/base', noise % 41 === 0 ? 3 : noise % 3, x, y);
          continue;
        }
        tile('tiles/cobble/base', noise, x, y);
        if (y === top) tile('tiles/grass-edge/edge', 0, x, y);
        if (x === right) tile('tiles/grass-edge/edge', 1, x, y);
        if (y === bottom) tile('tiles/grass-edge/edge', 2, x, y);
        if (x === left) tile('tiles/grass-edge/edge', 3, x, y);
      }
  }

  return {
    root,
    setOnline(value: boolean) {
      online = value;
    },
    resize(screenWidth: number, screenHeight: number) {
      // Integer scaling only, otherwise pixels would differ in size.
      const scale = Math.max(
        1,
        Math.floor(Math.min(screenWidth / MIN_WIDTH, screenHeight / MIN_HEIGHT)),
      );
      const width = Math.ceil(screenWidth / scale);
      const height = Math.ceil(screenHeight / scale);
      root.scale.set(scale);
      root.position.set(Math.floor(screenWidth / 2), Math.floor(screenHeight / 2));
      logo.position.set(0, -Math.floor(height / 2) + 12);
      lamp.position.set(0, Math.floor(height / 2) - Math.ceil(64 / scale));
      layGround(width, height);
      night.texture.destroy(true);
      night.texture = createNight(width, height);
    },
    /** A looping 4 s skirmish, time in seconds. */
    update(time: number) {
      animate(well, 'objects/well/idle', time * 5);
      animate(lamp, online ? 'ui/lantern/lit' : 'ui/lantern/unlit', time * 3);

      const t = time % 4;
      const walking = t < 1 || t >= 3;
      const step = t < 1 ? t : t >= 3 ? 4 - t : 1;
      hero.position.set(Math.round(-62 + step * 20), 52);
      heroShadow.position.set(hero.x, hero.y);
      hero.scale.x = t >= 3 ? -1 : 1;
      if (walking) animate(hero, 'characters/welldigger/walk-side', time * 8);
      else if (t < 1.4) animate(hero, 'characters/welldigger/attack-side', (t - 1) * 5);
      else animate(hero, 'characters/welldigger/idle-side', time * 2);

      monster.position.set(58, 52);
      monsterShadow.position.set(monster.x, monster.y);
      if (t >= 1.6 && t < 2) animate(monster, 'monsters/drowner/attack', (t - 1.6) * 5);
      else animate(monster, 'monsters/drowner/idle', time * 2);

      pick.visible = t >= 1.2 && t < 1.9;
      pick.position.set(Math.round(-32 + (t - 1.2) * 115), 44);
      drop.visible = t >= 1.8 && t < 2.6;
      drop.position.set(Math.round(48 - (t - 1.8) * 105), 45);
      animate(drop, 'monster-projectiles/droplet/fly', time * 10);
    },
  };
}

/** A stable pseudo-random number per tile, so the map does not flicker on resize. */
export function hash(x: number, y: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** One texture pixel per art pixel: transparent near the well, dithered steps of dark outside. */
function createNight(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is not available');
  const image = context.createImageData(width, height);
  const { color, max, steps, lightRadius, fade } = NIGHT;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const distance = Math.hypot(x - width / 2, (y - height / 2 - 20) * 1.3);
      const depth = Math.min(1, Math.max(0, (distance - lightRadius) / fade));
      const threshold = ((BAYER[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;
      const step = Math.min(steps, Math.floor(depth * steps + threshold)) / steps;
      image.data.set([...color, step * max * 255], (y * width + x) * 4);
    }
  context.putImageData(image, 0, 0);
  const texture = Texture.from(canvas, true);
  texture.source.scaleMode = 'nearest';
  return texture;
}
