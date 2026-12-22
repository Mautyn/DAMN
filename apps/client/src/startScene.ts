import { Container, Sprite, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';

const TILE = 16;
const MIN_WIDTH = 320;
const MIN_HEIGHT = 200;
const PLAZA = { left: -4, right: 3, top: -2, bottom: 3 };
/** Ułożone od najdalszych, bo kolejność dodania decyduje o zasłanianiu. */
const TREES = [
  [-118, -20],
  [104, -30],
  [-150, 34],
  [142, 26],
  [-100, 76],
  [126, 84],
] as const;

type Frames = (name: AnimationName) => Texture[];

/** Animowane tło strony startowej, narysowane wokół środka ekranu. */
export function createStartScene(frames: Frames) {
  const root = new Container();
  const ground = root.addChild(new Container());
  const actors = root.addChild(new Container());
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

  for (const [x, y] of TREES) add(actors, 'obiekty/drzewo/idle').position.set(x, y);
  const well = add(actors, 'obiekty/studnia/idle');
  well.position.set(0, 26);
  const hero = add(actors, 'postacie/studniarz/idle-side');
  const monster = add(actors, 'potwory/utopiec/idle');
  const pick = add(actors, 'pociski/kilof/fly', 0.5);
  const drop = add(actors, 'pociski-potworow/kropla/fly', 0.5);

  const logo = add(overlay, 'ui/logo/idle', 0);
  const lamp = add(overlay, 'ui/latarnia/zgaszona');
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
          // Kwiaty (ostatni wariant) mają być rzadkie.
          tile('kafle/trawa/base', noise % 11 === 0 ? 3 : noise % 3, x, y);
          continue;
        }
        tile('kafle/bruk/base', noise, x, y);
        if (y === top) tile('kafle/trawa-brzeg/brzeg', 0, x, y);
        if (x === right) tile('kafle/trawa-brzeg/brzeg', 1, x, y);
        if (y === bottom) tile('kafle/trawa-brzeg/brzeg', 2, x, y);
        if (x === left) tile('kafle/trawa-brzeg/brzeg', 3, x, y);
      }
  }

  return {
    root,
    setOnline(value: boolean) {
      online = value;
    },
    resize(screenWidth: number, screenHeight: number) {
      // Tylko całkowite powiększenie, inaczej piksele miałyby różne rozmiary.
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
    },
    /** Zapętlona potyczka: 4 s, czas w sekundach. */
    update(time: number) {
      animate(well, 'obiekty/studnia/idle', time * 5);
      animate(lamp, online ? 'ui/latarnia/swieci' : 'ui/latarnia/zgaszona', time * 3);

      const t = time % 4;
      const walking = t < 1 || t >= 3;
      const step = t < 1 ? t : t >= 3 ? 4 - t : 1;
      hero.position.set(Math.round(-62 + step * 20), 52);
      hero.scale.x = t >= 3 ? -1 : 1;
      if (walking) animate(hero, 'postacie/studniarz/walk-side', time * 8);
      else if (t < 1.4) animate(hero, 'postacie/studniarz/attack-side', (t - 1) * 5);
      else animate(hero, 'postacie/studniarz/idle-side', time * 2);

      monster.position.set(58, 52);
      if (t >= 1.6 && t < 2) animate(monster, 'potwory/utopiec/attack', (t - 1.6) * 5);
      else animate(monster, 'potwory/utopiec/idle', time * 2);

      pick.visible = t >= 1.2 && t < 1.9;
      pick.position.set(Math.round(-32 + (t - 1.2) * 115), 44);
      drop.visible = t >= 1.8 && t < 2.6;
      drop.position.set(Math.round(48 - (t - 1.8) * 105), 45);
      animate(drop, 'pociski-potworow/kropla/fly', time * 10);
    },
  };
}

/** Stała pseudolosowa liczba dla kafla, żeby mapa nie migała przy zmianie rozmiaru okna. */
function hash(x: number, y: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
