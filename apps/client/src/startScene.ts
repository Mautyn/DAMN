import { Container, Sprite, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { createNight } from './night.js';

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
/** The light of the plaza, from the centre of the screen. */
const LIGHT = { y: 20, radius: 60, fade: 150 };
const DARKNESS = 0.72;
/** Behind the windows of the menu it is almost night, so that they are easier to read. */
const MENU_DARKNESS = 0.86;

type Frames = (name: AnimationName) => Texture[];

/** Animated start page backdrop, drawn around the centre of the screen. */
export function createStartScene(frames: Frames) {
  const root = new Container();
  /** Beside the login form, which takes the right half of the screen. */
  const place = root.addChild(new Container());
  const ground = place.addChild(new Container());
  const shadows = place.addChild(new Container());
  const actors = place.addChild(new Container());
  const night = root.addChild(new Sprite());
  night.anchor.set(0.5);
  night.texture = createNight(1, 1, DARKNESS, []);
  const overlay = root.addChild(new Container());
  /** The well and the fight next to it. */
  const show = [] as Sprite[];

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
  const threats = root.addChild(new Container());
  const drop = add(threats, 'monster-projectiles/droplet/fly', 0.5);
  show.push(well, hero, monster, heroShadow, monsterShadow);

  const logo = add(overlay, 'ui/logo/idle', 0);
  const lamp = add(overlay, 'ui/lantern/unlit');
  let online = false;
  let menu = false;
  let screen = { width: 1, height: 1 };

  function layOut() {
    // Integer scaling only, otherwise pixels would differ in size.
    const scale = Math.max(
      1,
      Math.floor(Math.min(screen.width / MIN_WIDTH, screen.height / MIN_HEIGHT)),
    );
    const width = Math.ceil(screen.width / scale);
    const height = Math.ceil(screen.height / scale);
    // Whole tiles, so that the ground reaches both edges either way.
    const left = menu ? 0 : -Math.round(width / 4 / TILE) * TILE;
    root.scale.set(scale);
    root.position.set(Math.floor(screen.width / 2), Math.floor(screen.height / 2));
    place.position.x = threats.position.x = left;
    logo.position.set(0, -Math.floor(height / 2) + 12);
    lamp.position.set(left, Math.floor(height / 2) - 8);
    layGround(width - 2 * left, height);
    for (const sprite of show) sprite.visible = !menu;
    logo.visible = lamp.visible = !menu;
    night.texture.destroy(true);
    night.texture = createNight(width, height, menu ? MENU_DARKNESS : DARKNESS, [
      { ...LIGHT, x: width / 2 + left, y: height / 2 + (menu ? 0 : LIGHT.y) },
    ]);
  }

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
    /** Whether windows of the menu cover the middle of the scene, instead of the login form. */
    setMenu(value: boolean) {
      if (value === menu) return;
      menu = value;
      layOut();
    },
    resize(width: number, height: number) {
      screen = { width, height };
      layOut();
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

      pick.visible = !menu && t >= 1.2 && t < 1.9;
      pick.position.set(Math.round(-32 + (t - 1.2) * 115), 44);
      drop.visible = !menu && t >= 1.8 && t < 2.6;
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
