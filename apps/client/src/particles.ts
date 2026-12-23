import type { Vector } from '@damn/shared';
import { Sprite, Texture, type Container } from 'pixi.js';
import { moteAt, motesOf, type Burst, type BurstOptions, type Mote } from './burst.js';
import type { View } from './view.js';

/**
 * How many blocks there can be at once. In a larger fight the oldest ones make room, so neither
 * the frame rate nor the view of the threats depends on how much is going on.
 */
export const MAX_PARTICLES = 400;
/** How high above the feet blocks end that fly to someone, in tiles. */
const TARGET_HEIGHT = 0.6;

interface Options extends BurstOptions {
  /** How visible it is. 0.5 for what other players do. */
  alpha?: number;
  /** The blocks scatter first and then fly to this point, wherever it is by then. */
  target?: () => Vector | undefined;
}

interface Flying extends Pick<Options, 'target'> {
  mote: Mote;
  /** The middle of the burst on the ground. */
  at: Vector;
  age: number;
  alpha: number;
  sprite: Sprite;
}

/** Draws all blocks that fly for a moment. What they look like is a `Burst`. */
export function createParticles(layers: Record<Burst['layer'], Container>, view: View) {
  /** From the oldest. */
  const flying = new Set<Flying>();
  /** Sprites that wait to be used again, because making them is what costs time. */
  const spare: Record<Burst['layer'], Sprite[]> = { ground: [], air: [] };
  let seed = 0;

  function spriteOn(layer: Burst['layer']) {
    const sprite = spare[layer].pop();
    if (sprite) {
      sprite.visible = true;
      return sprite;
    }
    const added = layers[layer].addChild(new Sprite(Texture.WHITE));
    added.anchor.set(0.5);
    return added;
  }

  function remove(one: Flying) {
    flying.delete(one);
    one.sprite.visible = false;
    const layer = one.sprite.parent === layers.air ? 'air' : 'ground';
    spare[layer].push(one.sprite);
  }

  function draw({ mote, at, age, alpha, target, sprite }: Flying) {
    const now = moteAt(mote, age);
    const point = { x: at.x + now.x, y: at.y + now.y };
    let { height } = now;
    const end = target?.();
    if (end) {
      // Slowly at first, so that it is seen where they come from.
      const part = Math.min(1, age / mote.seconds) ** 3;
      point.x += (end.x - point.x) * part;
      point.y += (end.y - point.y) * part;
      height += (TARGET_HEIGHT - height) * part;
    }
    sprite.position.copyFrom(view.place(point, { x: 0, y: -height }));
    sprite.setSize(now.size);
    sprite.tint = now.colour;
    sprite.alpha = alpha * now.alpha;
  }

  return {
    /** Throws the blocks of a burst from this point on the ground, in tiles. */
    burst({ x, y }: Vector, burst: Burst, { alpha = 1, target, ...options }: Options = {}) {
      for (const mote of motesOf(burst, seed++, options)) {
        if (flying.size >= MAX_PARTICLES)
          for (const oldest of flying) {
            remove(oldest);
            break;
          }
        const one = { mote, at: { x, y }, age: 0, alpha, target, sprite: spriteOn(burst.layer) };
        flying.add(one);
        draw(one);
      }
    },

    clear() {
      for (const one of flying) remove(one);
    },

    /** Advances by a frame. */
    update(seconds: number) {
      for (const one of flying) {
        one.age += seconds;
        if (one.age >= one.mote.seconds) remove(one);
        else draw(one);
      }
    },
  };
}
export type Particles = ReturnType<typeof createParticles>;
