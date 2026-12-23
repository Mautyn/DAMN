import type { Vector } from '@damn/shared';
import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import {
  CUTS,
  placeOf,
  remainsOf,
  REMAINS_SECONDS,
  SPLINTER_SECONDS,
  splintersOf,
  type Piece,
} from './debrisPieces.js';
import { TILE, type View } from './view.js';

/** Remains are darker than the living, so that they do not look like a threat. */
const REMAINS_TINT = '#adaebb';
/** The size of splinters and of the blocks of trails, in art pixels. */
const BLOCK = 2;
const TRAIL_SECONDS = 0.2;
/** The part of its time after which a block turns half transparent, in one step. */
const FADE = 0.7;

/** Draws the short effects of projectiles and deaths. */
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
    seconds: number;
    alpha: number;
  }>();
  /** The blocks of each picture of a monster, cut once. */
  const cut = new Map<Texture, Texture[]>();

  function add(
    at: Vector,
    piece: Piece,
    texture: Texture,
    tint: string,
    seconds: number,
    alpha = 1,
  ) {
    const sprite = marks.addChild(new Sprite(texture));
    sprite.anchor.set(0.5);
    sprite.tint = tint;
    flying.add({ at, piece, sprite, age: 0, seconds, alpha });
    return sprite;
  }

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
        const block = blocks[mirrored ? mirror : i] as Texture;
        add(at, piece, block, REMAINS_TINT, REMAINS_SECONDS).scale.x = mirrored ? -1 : 1;
      });
    },

    /** A projectile has hit something this high above the ground while flying this way on the screen. */
    splinter(at: Vector, height: number, heading: number, colour: string, alpha: number) {
      for (const piece of splintersOf({ x: 0, y: -height }, heading))
        add(at, piece, Texture.WHITE, colour, SPLINTER_SECONDS, alpha).setSize(BLOCK);
    },

    /** Leaves one block of a trail this high above the ground. */
    trail(at: Vector, height: number, colour: string, alpha: number) {
      const piece = { x: 0, y: -height, height: 0, flight: { x: 0, y: 0 } };
      add(at, piece, Texture.WHITE, colour, TRAIL_SECONDS, alpha).setSize(BLOCK);
    },

    clear() {
      for (const { sprite } of flying) sprite.destroy();
      flying.clear();
    },

    /** Advances by a frame. */
    update(seconds: number) {
      for (const block of flying) {
        const { at, piece, sprite, alpha } = block;
        block.age += seconds;
        if (block.age >= block.seconds) {
          sprite.destroy();
          flying.delete(block);
          continue;
        }
        sprite.alpha = block.age > block.seconds * FADE ? alpha / 2 : alpha;
        sprite.position.copyFrom(view.place(at, placeOf(piece, block.age)));
      }
    },
  };
}
