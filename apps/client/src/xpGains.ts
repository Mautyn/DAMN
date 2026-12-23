import type { Vector } from '@damn/shared';
import type { Container } from 'pixi.js';
import type { View } from './view.js';
import { createWords } from './words.js';
import { xpGainsAt, XP_GAIN_SECONDS } from './xpGainFrame.js';

/** Bone, from the palette. Gold belongs to a new level. */
const COLOUR = '#e0dac8';

/** The XP of each kill, for a moment above the player's own character. */
export function createXpGains(layer: Container, view: View) {
  /** From the oldest. */
  let shown: { age: number; words: Container }[] = [];

  return {
    add(xp: number) {
      shown.push({ age: 0, words: layer.addChild(createWords(`+${xp} XP`, COLOUR)) });
    },

    clear() {
      for (const { words } of shown) words.destroy({ children: true });
      shown = [];
    },

    /** Advances by a frame. `position` is where the character's feet are, in tiles. */
    update(seconds: number, position: Vector, isLevelUp: boolean) {
      if (shown.length === 0) return;
      for (const gain of shown) gain.age += seconds;
      shown = shown.filter(({ age, words }) => {
        if (age < XP_GAIN_SECONDS) return true;
        words.destroy({ children: true });
        return false;
      });
      const { x, y } = view.place(position);
      const lines = xpGainsAt(
        shown.map(({ age }) => age),
        isLevelUp,
      );
      lines.forEach(({ height, alpha }, i) => {
        const words = shown[i]?.words;
        words?.position.set(x, y - height);
        if (words) words.alpha = alpha;
      });
    },
  };
}
