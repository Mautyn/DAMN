import {
  AFFLICTION_DATA,
  riteOf,
  TICKS_PER_SECOND,
  type Affliction,
  type EntityState,
  type MonsterKind,
  type RiteState,
  type Vector,
} from '@damn/shared';
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { TILE, type View } from './view.js';
import { createWords } from './words.js';

/** From the palette. None of them belongs to the threats. */
const COLOURS = { ward: '#e0ae3e', orbit: ['#9863b3', '#78b6ba'], spent: '#e0dac8' };
const SHADOW = '#08070c';
/** The blocks that circle a boss nobody can hurt. */
const ORBIT = { blocks: 12, size: 4, width: 2.2, depth: 0.9, height: 1.2, turns: 0.35 };
/** The time left, in art pixels. */
const BAR = { width: 40, height: 2 };
/** How far above the head the words end, and how high a line of them is, in art pixels. */
const ABOVE = 6;
const LINE = 13;
const BLOCKED_SECONDS = 0.6;
/** What covers a boss in its ward and after it. */
export const STANCE_TINTS = { warded: '#9863b3', spent: '#77758a' };

/** What the rite of a boss looks like: its name and time, the ward, and the weakness afterwards. */
export function createRites(layer: Container, view: View) {
  let state: RiteState | null = null;
  let left = 0;
  let total = 1;
  let age = 0;
  let shown: { root: Container; bar: Graphics; blocks: Sprite[] } | null = null;
  /** The answer to a shot at the ward. */
  let blocked: { words: Container; age: number } | null = null;

  function clear() {
    shown?.root.destroy({ children: true });
    shown = null;
    blocked = null;
  }

  function build(kind: MonsterKind, { phase, isWarded }: RiteState) {
    const root = layer.addChild(new Container());
    const colour = isWarded ? COLOURS.ward : COLOURS.spent;
    const words = root.addChild(
      createWords(isWarded ? (riteOf(kind, phase)?.name ?? '') : 'Spent!', colour),
    );
    words.position.set(0, -LINE);
    const { width, height } = BAR;
    root.addChild(new Graphics().rect(-width / 2 - 1, 0, width + 2, height + 2).fill(SHADOW));
    const bar = root.addChild(new Graphics().rect(0, 0, width, height).fill(colour));
    bar.position.set(-width / 2, 1);
    const blocks = Array.from({ length: isWarded ? ORBIT.blocks : 0 }, (_, i) => {
      const block = root.addChild(new Sprite(Texture.WHITE));
      block.anchor.set(0.5);
      block.setSize(ORBIT.size);
      block.tint = COLOURS.orbit[i % COLOURS.orbit.length] ?? SHADOW;
      return block;
    });
    return { root, bar, blocks };
  }

  return {
    clear() {
      clear();
      state = null;
    },

    set(rite: RiteState | null) {
      clear();
      state = rite;
      age = 0;
      left = total = (rite?.left ?? 0) / TICKS_PER_SECOND;
    },

    /** How this monster looks because of a rite, if any. */
    tintOf(id: number) {
      if (state?.boss !== id) return null;
      return state.isWarded ? STANCE_TINTS.warded : STANCE_TINTS.spent;
    },

    /** The player has just shot at this monster. */
    hit(id: number) {
      if (!shown || !state?.isWarded || state.boss !== id || blocked) return;
      const words = shown.root.addChild(createWords('Immune', COLOURS.spent));
      words.position.set(0, -2 * LINE);
      blocked = { words, age: 0 };
    },

    /** Advances by a frame. `height` is that of the picture of the boss, in art pixels. */
    update(
      seconds: number,
      find: (id: number) => EntityState | undefined,
      heightOf: (id: number) => number,
    ) {
      age += seconds;
      left = Math.max(0, left - seconds);
      const boss = state && find(state.boss);
      if (!state || !boss) return clear();
      shown ??= build(boss.kind as MonsterKind, state);
      const { root, bar, blocks } = shown;
      const { x, y } = view.place(boss);
      // A tall boss may stand at the edge of the screen, and the words stay on it.
      const edge = Math.ceil(layer.toLocal({ x: 0, y: 0 }).y) + 3 * LINE;
      const top = Math.max(-heightOf(boss.id) - ABOVE, edge - y);
      root.position.set(x, y + top);
      bar.scale.x = Math.ceil((left / total) * BAR.width) / BAR.width;
      const { width, depth, height, turns } = ORBIT;
      blocks.forEach((block, i) => {
        const angle = 2 * Math.PI * (i / blocks.length + age * turns);
        block.position.set(
          Math.round(Math.cos(angle) * width * TILE),
          Math.round((Math.sin(angle) * depth - height) * TILE - top),
        );
        // Behind the boss they are only a shimmer.
        block.alpha = Math.sin(angle) > 0 ? 1 : 0.5;
      });
      if (!blocked) return;
      blocked.age += seconds;
      if (blocked.age < BLOCKED_SECONDS) return;
      blocked.words.destroy({ children: true });
      blocked = null;
    },
  };
}

/** The glow around a projectile that does something to a player. Reserved for threats. */
export const GLOWS: Record<Affliction, string> = {
  chill: '#2fb4ff',
  snare: '#58f03c',
  burn: '#ff7d12',
  drain: '#c458ff',
  dread: '#2ff0c8',
};
/** What covers a player with it, from the rest of the palette. */
const AILING: Record<Affliction, string> = {
  chill: '#78b6ba',
  snare: '#8f9c4c',
  burn: '#d0772b',
  drain: '#40748c',
  dread: '#9863b3',
};
/** How far below the feet the first word is, under the kill streak. */
const BELOW = 18;

/** What ails the player's own character, in words below its feet. */
export function createAfflictions(layer: Container, view: View) {
  let root: Container | null = null;
  let ids: Affliction[] = [];

  function clear() {
    root?.destroy({ children: true });
    root = null;
    ids = [];
  }

  return {
    clear,
    set(now: Affliction[]) {
      clear();
      ids = now;
      if (ids.length === 0) return;
      const lines = layer.addChild(new Container());
      ids.forEach((id, i) => {
        const words = lines.addChild(createWords(AFFLICTION_DATA[id].name, AILING[id]));
        words.position.set(0, BELOW + i * LINE);
      });
      root = lines;
    },
    tint: () => (ids[0] ? AILING[ids[0]] : null),
    /** `position` is where the character's feet are, in tiles. */
    update(position: Vector) {
      const { x, y } = view.place(position);
      root?.position.set(x, y);
    },
  };
}
