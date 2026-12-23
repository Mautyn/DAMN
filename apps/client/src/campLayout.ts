import type { Vector } from '@damn/shared';
import { artScale, MIN_HEIGHT, MIN_WIDTH } from './artScale.js';

/** What the buttons of the menu and the status line take at the bottom. */
const FOOTER = 41;
const MARGIN = 4;
/** From the top of the title to the bottom of the lowest name, on the smallest screen. */
const LOWEST = MIN_HEIGHT - FOOTER - MARGIN;
/** How much taller it gets where there is room. */
const MAX_STRETCH = 45;
/** From the feet to the name, past the ring around the chosen character. */
const GAP = 5;
/** The name and the level under the feet. */
const LABEL = GAP + 24;

/**
 * Where everything in the camp is, in art pixels from the top left corner of the screen. The scene
 * is drawn by Pixi and its texts and buttons are HTML, so both take their places from here.
 */
export function campLayout(screenWidth: number, screenHeight: number) {
  const scale = artScale(screenWidth, screenHeight);
  const width = Math.max(MIN_WIDTH, Math.floor(screenWidth / scale));
  const height = Math.max(MIN_HEIGHT, Math.floor(screenHeight / scale));
  const free = height - FOOTER - MARGIN;
  const stretch = Math.min(MAX_STRETCH, free - LOWEST);
  const taken = LOWEST + stretch;
  const top = MARGIN + Math.floor((free - taken) / 2);

  const panelWidth = Math.min(170, Math.max(132, Math.floor(width * 0.4)));
  const panel = { x: width - MARGIN - panelWidth, y: top, width: panelWidth, height: taken };
  const middle = Math.floor(panel.x / 2);
  /** From the fire to the characters beside it. */
  const spread = Math.min(80, middle - 40);
  const front = top + taken - LABEL;
  const fire: Vector = { x: middle, y: front - 50 - Math.floor(stretch / 4) };
  const beside = fire.y + 4;
  const behind = fire.y - 22 - Math.floor(stretch / 4);

  return {
    scale,
    width,
    height,
    /** The description of the chosen character. */
    panel,
    title: { x: middle, y: top },
    fire,
    /** Where the character of each slot has its feet. */
    slots: [
      { x: middle - spread, y: beside },
      { x: middle + spread, y: beside },
      { x: middle, y: front },
    ] as Vector[],
    /** The bottom middle of each tent. */
    tents: [
      { x: middle - spread, y: behind },
      { x: middle + spread, y: behind },
      { x: middle, y: behind - 4 },
    ] as Vector[],
    /** The most that a name can take without touching another one. */
    labelWidth: Math.min(112, 2 * (spread - 16), 2 * (middle - spread - 2)),
    /** How far the bare ground around the fire reaches. */
    clearing: spread + 44,
  };
}

export type CampLayout = ReturnType<typeof campLayout>;
