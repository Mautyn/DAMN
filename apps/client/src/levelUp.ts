import type { Vector } from '@damn/shared';
import { Container, Sprite, Text, Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { createArea } from './effects.js';
import { levelUpAt, LEVEL_UP_SECONDS } from './levelUpFrame.js';
import { TILE } from './tileLayer.js';

/** From the palette: the outline and gold. */
const COLOURS = { shadow: '#08070c', text: '#e0ae3e', ring: [0xe0, 0xae, 0x3e] as const };

/** The short celebration around the player's own character when it gains a level. */
export function createLevelUp(
  frames: (name: AnimationName) => Texture[],
  /** On the ground, for the ring. */
  marks: Container,
  /** Above what stands on the ground and below threats, for the sparks and the words. */
  layer: Container,
  /** From tiles to pixels. */
  snap: (tiles: number) => number,
) {
  const rings = new Map<number, Texture>();
  let shown: {
    age: number;
    ring: Sprite;
    over: Container;
    sparks: Sprite[];
    words: Container;
  } | null = null;

  function ringOf(radius: number) {
    let texture = rings.get(radius);
    if (!texture) rings.set(radius, (texture = createArea(radius, COLOURS.ring)));
    return texture;
  }

  function createWords() {
    const words = new Container();
    for (const [fill, offset] of [
      [COLOURS.shadow, 1],
      [COLOURS.text, 0],
    ] as const) {
      const text = words.addChild(
        new Text({
          text: 'LEVEL UP!',
          // The font is on whole pixels only at this size.
          style: { fontFamily: 'Well Damn', fontSize: 12, fill },
          resolution: 1,
          textureStyle: { scaleMode: 'nearest' },
        }),
      );
      text.position.set(offset - Math.floor(text.width / 2), offset);
    }
    return words;
  }

  function clear() {
    shown?.ring.destroy();
    shown?.over.destroy({ children: true });
    shown = null;
  }

  return {
    /** Starts from the beginning, also when the last one is still on. */
    start() {
      clear();
      const ring = marks.addChild(new Sprite());
      ring.anchor.set(0.5);
      // The same size of blocks as the areas of class items, see `createArea`.
      ring.scale.set(4);
      const over = layer.addChild(new Container());
      shown = { age: 0, ring, over, sparks: [], words: over.addChild(createWords()) };
    },

    clear,

    /** Advances by a frame. `position` is where the character's feet are, in tiles. */
    update(seconds: number, position: Vector) {
      if (!shown) return;
      const { ring, over, sparks, words } = shown;
      const frame = levelUpAt(shown.age);
      shown.age += seconds;
      if (shown.age > LEVEL_UP_SECONDS) return clear();

      ring.visible = frame.ring !== null;
      if (frame.ring !== null) ring.texture = ringOf(frame.ring);
      ring.position.set(snap(position.x), snap(position.y));

      const textures = frames('effects/spark/rise');
      frame.sparks.forEach((spark, i) => {
        let sprite = sparks[i];
        if (!sprite) {
          sprite = sparks[i] = over.addChild(new Sprite());
          sprite.anchor.set(0.5, 1);
        }
        sprite.visible = !!spark;
        if (!spark) return;
        sprite.texture = textures[spark.frame % textures.length] as Texture;
        sprite.position.set(snap(position.x + spark.x), snap(position.y - spark.height));
      });

      words.position.set(snap(position.x), snap(position.y) - Math.round(frame.words * TILE));
    },
  };
}
