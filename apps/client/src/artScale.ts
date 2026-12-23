/** The smallest screen that the game fits in, in art pixels. */
export const MIN_WIDTH = 320;
export const MIN_HEIGHT = 200;

/**
 * How many screen pixels an art pixel takes, the same as `--px` in ui/ui.css. A whole number,
 * otherwise pixels would differ in size.
 */
export const artScale = (width: number, height: number) =>
  Math.max(1, Math.floor(Math.min(width / MIN_WIDTH, height / MIN_HEIGHT)));
