import type { ClassId } from '@damn/shared';
import { Container, Sprite, Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { campLayout } from './campLayout.js';
import { hash } from './hash.js';
import { createNight, FLATTENING } from './night.js';
import { Picture, type Colour } from './picture.js';

const TILE = 16;
/** Whoever sits by the fire is three times bigger than in the game. */
const FIGURE_SCALE = 3;
const TENTS = [
  'objects/tent-green/idle',
  'objects/tent-grey/idle',
  'objects/tent-purple/idle',
] as const;
const EARTH: Colour = [74, 43, 38];
const FIRELIGHT: Colour = [208, 119, 43];
const DARKNESS = 0.86;
/** How dark the camp gets behind the forms, so that they are easy to read. */
const DIMMED = 0.7;
/** Those who are not chosen stand a little in the dark. */
const UNCHOSEN = 0x9a96a4;
/** Distances between the trees. */
const TREES = { x: 28, y: 20 };

type Frames = (name: AnimationName) => Texture[];

export interface Figure {
  /** Counted from 1. */
  slot: number;
  class: ClassId;
}

/** Light, or bare ground, that fades out around the middle of the texture. */
function paintGlow(radius: number, fade: number, colour: Colour, strength: number) {
  const x = radius + fade;
  const y = Math.ceil(x / FLATTENING);
  const picture = new Picture(2 * x + 1, 2 * y + 1);
  picture.glow({ x, y, radius, fade }, colour, strength);
  return picture.toTexture();
}

/** The night camp in Deepwood behind the character select, see `campLayout`. */
export function createCampScene(frames: Frames) {
  const root = new Container();
  const ground = root.addChild(new Container());
  const earth = root.addChild(new Sprite());
  const scenery = root.addChild(new Container());
  const night = root.addChild(new Sprite());
  const glow = root.addChild(new Sprite(paintGlow(14, 120, FIRELIGHT, 0.34)));
  const people = root.addChild(new Container());
  const dimness = root.addChild(new Sprite(createNight(1, 1, DIMMED, [])));
  earth.anchor.set(0.5);
  glow.anchor.set(0.5);
  root.visible = dimness.visible = false;

  const add = (parent: Container, name: AnimationName, x: number, y: number, anchorY = 1) => {
    const sprite = parent.addChild(new Sprite(frames(name)[0]));
    sprite.anchor.set(0.5, anchorY);
    sprite.position.set(x, y);
    return sprite;
  };
  const animate = (sprite: Sprite, name: AnimationName, frame: number) => {
    const list = frames(name);
    sprite.texture = list[Math.floor(frame) % list.length] as Texture;
  };
  const replaceTexture = (sprite: Sprite, texture: Texture) => {
    // The empty one at the start belongs to everyone.
    if (sprite.texture !== Texture.EMPTY) sprite.texture.destroy(true);
    sprite.texture = texture;
  };
  const clear = (container: Container) =>
    container.removeChildren().forEach((child) => child.destroy());

  let layout = campLayout(1, 1);
  let fire: Sprite | null = null;
  let figures: Figure[] = [];
  let chosen: number | null = null;
  let bodies: { sprite: Sprite; class: ClassId }[] = [];
  let arrow: { sprite: Sprite; y: number } | null = null;

  function drawForest() {
    const { width, height, fire: middle, clearing, tents } = layout;
    clear(ground);
    for (let y = 0; y * TILE < height; y++)
      for (let x = 0; x * TILE < width; x++) {
        const noise = hash(x, y);
        const list = frames('tiles/deepwood/base');
        // The last variant should be rare.
        const tile = new Sprite(list[noise % 41 === 0 ? 3 : noise % 3]);
        tile.position.set(x * TILE, y * TILE);
        ground.addChild(tile);
      }

    clear(scenery);
    // From the top down, so that whatever is nearer covers what is farther.
    const things: { name: AnimationName; x: number; y: number; flipped?: boolean }[] = [];
    for (let row = 0; row * TREES.y < height + 40; row++)
      for (let column = 0; column * TREES.x < width + 20; column++) {
        const noise = hash(column, row);
        const x = column * TREES.x + (row % 2) * 14 + (noise % 9) - 4;
        const y = row * TREES.y + ((noise >> 4) % 7);
        // Trees grow around the tents, and those in front must not cover any names.
        const reach = y < middle.y ? 48 : 118;
        if (Math.hypot((x - middle.x) / (clearing + 12), (y - middle.y) / reach) < 1) continue;
        things.push({ name: 'objects/spruce/idle', x, y, flipped: noise % 2 === 0 });
      }
    tents.forEach(({ x, y }, i) => things.push({ name: TENTS[i] ?? TENTS[0], x, y }));
    things.sort((a, b) => a.y - b.y);
    for (const { name, x, y, flipped } of things)
      add(scenery, name, x, y).scale.x = flipped ? -1 : 1;
    fire = add(scenery, 'objects/bonfire/idle', middle.x, middle.y);
  }

  function drawPeople() {
    clear(people);
    bodies = [];
    arrow = null;
    for (const { slot, class: classId } of figures) {
      const place = layout.slots[slot - 1];
      if (!place) continue;
      const { x, y } = place;
      const isChosen = slot === chosen;
      // The middle of the feet, which are a little above their lowest point.
      const middle = y - 3;
      const shadow = add(people, 'objects/shadow/idle', x, middle, 0.5);
      shadow.scale.set(FIGURE_SCALE);
      shadow.alpha = 0.5;
      if (isChosen) add(people, 'objects/camp-ring/idle', x, middle, 0.5);
      const sprite = add(people, `characters/${classId}/idle-down`, x, y);
      // Everyone holds the weapon on the side of the fire.
      sprite.scale.set(slot === 2 ? -FIGURE_SCALE : FIGURE_SCALE, FIGURE_SCALE);
      if (!isChosen) sprite.tint = UNCHOSEN;
      bodies.push({ sprite, class: classId });
      if (isChosen) {
        const top = y - 16 * FIGURE_SCALE - 2;
        arrow = { sprite: add(people, 'objects/camp-arrow/idle', x, top), y: top };
      }
    }
  }

  return {
    root,
    /** Who sits by the fire, and the slot of the chosen one. */
    setFigures(next: Figure[], slot: number | null) {
      figures = next;
      chosen = slot;
      drawPeople();
    },
    /** Whether a form covers the camp. */
    setDimmed(value: boolean) {
      dimness.visible = value;
    },
    resize(screenWidth: number, screenHeight: number) {
      layout = campLayout(screenWidth, screenHeight);
      const { scale, width, height, fire: middle, clearing } = layout;
      root.scale.set(scale);
      // The screen may end in the middle of an art pixel.
      const size = { width: width + 1, height: height + 1 };
      dimness.setSize(size.width, size.height);
      replaceTexture(earth, paintGlow(clearing - 16, 24, EARTH, 1));
      earth.position.set(middle.x, middle.y + 8);
      glow.position.set(middle.x, middle.y - 8);
      const light = { x: middle.x, y: middle.y - 8, radius: 64, fade: 100 };
      replaceTexture(night, createNight(size.width, size.height, DARKNESS, [light]));
      drawForest();
      drawPeople();
    },
    /** Time in seconds. */
    update(time: number) {
      if (fire) animate(fire, 'objects/bonfire/idle', time * 6);
      // The fire flickers.
      glow.alpha = [1, 0.9, 0.96, 0.86][Math.floor(time * 6) % 4] ?? 1;
      for (const { sprite, class: classId } of bodies)
        animate(sprite, `characters/${classId}/idle-down`, time * 2);
      if (arrow) arrow.sprite.y = arrow.y - (Math.floor(time * 2) % 2);
    },
  };
}

export type CampScene = ReturnType<typeof createCampScene>;
