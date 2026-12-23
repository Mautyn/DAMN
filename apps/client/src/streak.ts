import { STREAK, TICKS_PER_SECOND, type Vector } from '@damn/shared';
import { Container, Graphics } from 'pixi.js';
import type { View } from './view.js';
import { createWords } from './words.js';

/** Gold and, for a streak that cannot get any better, ember. Both from the palette. */
const COLOURS = { usual: '#e0ae3e', best: '#ed7a26' };
const SHADOW = '#08070c';
/** The first kills are nothing special yet. */
const SHOWN_FROM = 2;
/** The bar of the time left, in art pixels, and how far below the feet it and the words are. */
const BAR = { width: 20, height: 1, top: 4 };
const WORDS = 6;
const SECONDS = STREAK.ticks / TICKS_PER_SECOND;

/** The kill streak of the player's own character, below its feet. */
export function createStreak(layer: Container, view: View) {
  let left = 0;
  let shown: { root: Container; bar: Graphics } | null = null;

  function clear() {
    shown?.root.destroy({ children: true });
    shown = null;
  }

  return {
    clear,

    /** Call it for every kill that counts, and with 0 when the streak is over. */
    set(kills: number) {
      clear();
      if (kills < SHOWN_FROM) return;
      left = SECONDS;
      const colour = kills >= STREAK.most ? COLOURS.best : COLOURS.usual;
      const root = layer.addChild(new Container());
      const words = root.addChild(createWords(`x${kills}`, colour));
      words.position.set(0, WORDS);
      const { width, height, top } = BAR;
      root.addChild(
        new Graphics().rect(-width / 2 - 1, top - 1, width + 2, height + 2).fill(SHADOW),
      );
      const bar = root.addChild(new Graphics().rect(0, 0, width, height).fill(colour));
      bar.position.set(-width / 2, top);
      shown = { root, bar };
    },

    /** Advances by a frame. `position` is where the character's feet are, in tiles. */
    update(seconds: number, position: Vector) {
      if (!shown) return;
      left = Math.max(0, left - seconds);
      const { root, bar } = shown;
      bar.scale.x = Math.ceil((left / SECONDS) * BAR.width) / BAR.width;
      const { x, y } = view.place(position);
      root.position.set(x, y);
    },
  };
}
