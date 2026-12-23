import type { Vector } from '@damn/shared';
import type { Container } from 'pixi.js';
import type { View } from './view.js';
import { createWords } from './words.js';

/** Gold, from the palette. */
const COLOUR = '#e0ae3e';
const SECONDS = 2;
const FADE_SECONDS = 0.5;
/** How high above the hole the words are, in art pixels. */
const HEIGHT = 16;

/** The last words of treasurers who got away, above their holes. */
export function createFarewells(layer: Container, view: View) {
  const shown = new Map<Container, { at: Vector; age: number }>();
  const remove = (words: Container) => {
    words.destroy({ children: true });
    shown.delete(words);
  };

  return {
    add({ x, y }: Vector) {
      shown.set(layer.addChild(createWords('Tax free', COLOUR)), { at: { x, y }, age: 0 });
    },

    clear() {
      for (const words of shown.keys()) remove(words);
    },

    /** Advances by a frame. */
    update(seconds: number) {
      for (const [words, farewell] of shown) {
        farewell.age += seconds;
        if (farewell.age >= SECONDS) {
          remove(words);
          continue;
        }
        const { x, y } = view.place(farewell.at);
        words.position.set(x, y - HEIGHT);
        words.alpha = Math.min(1, (SECONDS - farewell.age) / FADE_SECONDS);
      }
    },
  };
}
