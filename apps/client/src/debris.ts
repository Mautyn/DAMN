import type { Vector } from '@damn/shared';
import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { CUTS, placeOf, remainsOf, REMAINS_SECONDS, type Piece } from './debrisPieces.js';
import { TILE, type View } from './view.js';

/** Remains are darker than the living, so that they do not look like a threat. */
const REMAINS_TINT = '#adaebb';
/** The part of its time after which a block turns half transparent, in one step. */
const FADE = 0.7;

/** Draws the blocks that dying monsters break into. */
export function createDebris(
  /** On the ground, so that nothing here ever covers a character or a projectile. */
  marks: Container,
  view: View,
) {
  const flying = new Set<{
    /** The point on the ground that the piece is measured from, on the screen. */
    at: Vector;
    piece: Piece;
    sprite: Sprite;
    age: number;
  }>();
  /** The blocks of each picture of a monster, cut once. */
  const cut = new Map<Texture, Texture[]>();

  function blocksOf(texture: Texture) {
    let blocks = cut.get(texture);
    if (!blocks) {
      const { source, frame } = texture;
      const width = frame.width / CUTS;
      const height = frame.height / CUTS;
      blocks = Array.from({ length: CUTS ** 2 }, (_, i) => {
        const x = frame.x + (i % CUTS) * width;
        const y = frame.y + Math.floor(i / CUTS) * height;
        return new Texture({ source, frame: new Rectangle(x, y, width, height) });
      });
      cut.set(texture, blocks);
    }
    return blocks;
  }

  return {
    /** Breaks a monster that has just died into blocks. Its feet are so far below `at`. */
    shatter(texture: Texture, at: Vector, feet: number, mirrored: boolean) {
      const blocks = blocksOf(texture);
      const size = [texture.width / TILE, texture.height / TILE] as const;
      remainsOf({ x: 0, y: feet }, ...size).forEach((piece, i) => {
        const mirror = i - (i % CUTS) + CUTS - 1 - (i % CUTS);
        const sprite = marks.addChild(new Sprite(blocks[mirrored ? mirror : i]));
        sprite.anchor.set(0.5);
        sprite.tint = REMAINS_TINT;
        sprite.scale.x = mirrored ? -1 : 1;
        flying.add({ at, piece, sprite, age: 0 });
      });
    },

    clear() {
      for (const { sprite } of flying) sprite.destroy();
      flying.clear();
    },

    /** Advances by a frame. */
    update(seconds: number) {
      for (const block of flying) {
        const { at, piece, sprite } = block;
        block.age += seconds;
        if (block.age >= REMAINS_SECONDS) {
          sprite.destroy();
          flying.delete(block);
          continue;
        }
        sprite.alpha = block.age > REMAINS_SECONDS * FADE ? 0.5 : 1;
        sprite.position.copyFrom(view.place(at, placeOf(piece, block.age)));
      }
    },
  };
}
