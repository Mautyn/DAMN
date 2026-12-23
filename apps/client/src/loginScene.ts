import { Container, Sprite, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { COLOURS, groundAt, paintLand, paintSky } from './loginBackdrop.js';
import { layOutLogin } from './loginLayout.js';
import { Picture, type Colour } from './picture.js';
import { hash } from './startScene.js';

const MIN_WIDTH = 320;
const MIN_HEIGHT = 200;
/** Seconds after which everything repeats. */
const LOOP = 4;
const TURN = 2 * Math.PI;
/** The Bies is this many times bigger than in the game, and the well and the heroes twice. */
const BIES_SCALE = 3;
const BIES_BOTTOM = 234;
/** The rows of its picture with the head, below which gold is not an eye. */
const BIES_HEAD = 24;
/** The part of the loop when its eyes are closed. */
const BLINK = { from: 0.45, to: 0.525 };
const TWINKLES = 16;
const PUFFS = 4;
const MOTES = 14;
/** From the well and from the top of the sky as it is composed, with the width. */
const CLOUDS = [
  [-230, 34, 90],
  [-26, 60, 68],
  [40, 98, 70],
  [150, 78, 110],
  [290, 40, 80],
  [420, 66, 100],
] as const;
/** On the left and on the right of the well, the closer ones first. */
const HEROES = [
  ['characters/welldigger/idle-side', -1],
  ['characters/mage/idle-side', 1],
  ['characters/warrior/idle-side', -1],
  ['characters/archer/idle-side', 1],
] as const;

type Frames = (name: AnimationName) => Texture[];

/** The page for logging in: the Bies behind the village, and the curse rising from the well. */
export function createLoginScene(frames: Frames) {
  const root = new Container();
  const add = (texture: Texture | undefined, anchorY = 1) => {
    const sprite = root.addChild(new Sprite(texture));
    sprite.anchor.set(0.5, anchorY);
    return sprite;
  };
  const many = (count: number, texture: Texture) =>
    Array.from({ length: count }, () => add(texture, 0.5));
  const animate = (sprite: Sprite, name: AnimationName, frame: number) => {
    const list = frames(name);
    sprite.texture = list[Math.floor(frame) % list.length] as Texture;
  };

  // From the back to the front.
  const sky = root.addChild(new Sprite());
  const twinkles = many(TWINKLES, paintTwinkle().toTexture());
  const clouds = CLOUDS.map(([, , width], i) => add(paintCloud(width, i).toTexture(), 0));
  const bies = paintBies(frames('monsters/well-bies/idle')[0] as Texture);
  const body = add(bies.body.toTexture());
  const eyes = add(bies.eyes.toTexture());
  body.scale.set(BIES_SCALE);
  eyes.scale.set(BIES_SCALE);
  const land = root.addChild(new Sprite());
  const smoke = root.addChild(new Container());
  const puffs = [1, 2, 3].map((radius) => {
    const picture = new Picture(2 * radius + 1, 2 * radius + 1);
    picture.ellipse(0, 0, picture.width, picture.height, COLOURS.lightStone);
    return picture.toTexture();
  });
  const well = add(frames('objects/well/idle')[0]);
  well.scale.set(2);
  const glow = new Picture(61, 47);
  glow.glow({ x: 30, y: 23, radius: 8, fade: 22 }, COLOURS.lilac, 0.35);
  const wellGlow = add(glow.toTexture(), 0.5);
  const motes = Array.from({ length: MOTES }, (_, i) => {
    const picture = new Picture(1, 1);
    picture.dot(0, 0, i % 3 ? COLOURS.lilac : COLOURS.white);
    return add(picture.toTexture(), 0);
  });
  const heroes = HEROES.map(([name, side]) => {
    const shadow = add(frames('objects/shadow/idle')[0], 0.5);
    shadow.scale.set(2);
    shadow.alpha = 0.5;
    const sprite = add(frames(name)[0]);
    sprite.scale.set(-2 * side, 2);
    return { name, side, sprite, shadow };
  });
  const lamp = add(frames('ui/lantern/unlit')[0]);
  const logo = add(frames('ui/logo/idle')[0], 0);

  let online = false;
  let layout = layOutLogin(MIN_WIDTH, MIN_HEIGHT);
  let chimneys: { x: number; y: number }[] = [];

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
      layout = layOutLogin(width, height);
      const { centre, down, moon } = layout;

      const painted = paintLand(width, height, layout, frames);
      chimneys = painted.chimneys;
      for (const [sprite, picture] of [
        [sky, paintSky(width, height, layout)],
        [land, painted.picture],
      ] as const) {
        sprite.texture.destroy(true);
        sprite.texture = picture.toTexture();
      }
      smoke.removeChildren().forEach((child) => child.destroy());
      for (let i = 0; i < chimneys.length * PUFFS; i++)
        smoke.addChild(new Sprite(puffs[0])).anchor.set(0.5);

      twinkles.forEach((sprite, i) => {
        const y = 4 + (hash(i, 6) % Math.max(20, moon - 20));
        sprite.position.set(hash(i, 5) % width, y);
      });
      well.position.set(centre, groundAt(0) + down + 18);
      wellGlow.position.set(centre, groundAt(0) + down - 14);
      heroes.forEach(({ side, sprite, shadow }, i) => {
        const distance = layout.heroes[Math.floor(i / 2)];
        sprite.visible = shadow.visible = distance !== undefined;
        const x = side * (distance ?? 0);
        sprite.position.set(centre + x, groundAt(x) + down + 16);
        shadow.position.set(sprite.x, sprite.y - 2);
      });
      // Before the well, because the form may reach down to both corners of its side.
      lamp.position.set(centre, height - 2);
      logo.position.set(layout.logo, 20);
    },
    /** Time in seconds. */
    update(time: number) {
      const { centre, down, moon } = layout;
      const part = (time % LOOP) / LOOP;
      twinkles.forEach((sprite, i) => {
        sprite.visible = (part + i / 8) % 1 < 0.1;
      });
      clouds.forEach((sprite, i) => {
        const [x, y] = CLOUDS[i] ?? [0, 0];
        const drift = Math.round(3 * Math.sin((part + i / CLOUDS.length) * TURN));
        sprite.position.set(centre + x + drift, y + moon - 104);
      });

      const breath = Math.round(3 * Math.sin(part * TURN));
      body.position.set(centre, BIES_BOTTOM + down + breath);
      eyes.position.copyFrom(body.position);
      eyes.visible = part < BLINK.from || part >= BLINK.to;

      smoke.children.forEach((child, i) => {
        const puff = child as Sprite;
        const chimney = chimneys[Math.floor(i / PUFFS)];
        const age = (part * 2 + (i % PUFFS) / PUFFS) % 1;
        puff.visible = age < 0.8;
        if (!chimney || !puff.visible) return;
        puff.texture = puffs[Math.floor(age * 3)] ?? puff.texture;
        const x = chimney.x + Math.round(3 * Math.sin(age * 6));
        puff.position.set(x, chimney.y - Math.floor(age * 18));
      });

      animate(well, 'objects/well/idle', time * 5);
      motes.forEach((sprite, i) => {
        const age = (part + i / MOTES) % 1;
        sprite.visible = age < 0.9;
        sprite.scale.set(age < 0.5 ? 2 : 1);
        const x = Math.round(Math.sin(i * 2.4 + age * 5) * (10 + 16 * age));
        sprite.position.set(centre + x, groundAt(0) + down - 20 - Math.floor(age * 95));
      });
      heroes.forEach(({ name, sprite }, i) => animate(sprite, name, time * 2 + i / 2));
      animate(lamp, online ? 'ui/lantern/lit' : 'ui/lantern/unlit', time * 3);
    },
  };
}

function paintTwinkle() {
  const picture = new Picture(3, 3);
  for (const [x, y] of [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, 1],
    [1, 2],
  ] as const)
    picture.dot(x, y, COLOURS.white);
  return picture;
}

function paintCloud(width: number, seed: number) {
  const picture = new Picture(width + 10, 14);
  const colour: Colour = seed % 2 ? COLOURS.purple : COLOURS.darkPurple;
  for (let i = 0; i < 6; i++) {
    const top = 4 + (hash(i, seed) % 5);
    picture.ellipse((i * width) / 7, top, width / 3.4, 13 - top, colour);
  }
  // Afterwards, because the parts lie over each other.
  for (let i = 3; i < picture.pixels.length; i += 4) if (picture.pixels[i]) picture.pixels[i] = 190;
  return picture;
}

/** Its silhouette and, apart from it, the eyes. */
function paintBies(texture: Texture) {
  const source = Picture.of(texture);
  const body = new Picture(source.width, source.height);
  const eyes = new Picture(source.width, source.height);
  for (let y = 0; y < source.height; y++)
    for (let x = 0; x < source.width; x++) {
      const { colour, alpha } = source.at(x, y);
      if (alpha) body.dot(x, y, COLOURS.shadow);
      if (y < BIES_HEAD && colour.every((c, i) => c === COLOURS.gold[i])) eyes.dot(x, y, colour);
    }
  return { body, eyes };
}
