/** What the login form takes on the right, in art pixels. The same numbers are in `style.css`. */
const FORM = { min: 176, max: 220, margin: 6, gap: 8 };
/** The height the scene is composed for. On a lower screen its parts move closer together. */
const FULL_HEIGHT = 270;
/** How far from the well the closer pair of heroes stands, at most and beside the farther pair. */
const HERO = { max: 66, min: 57 };
/** From the closer pair to the farther one. */
const HERO_GAP = 24;
/** Half of a hero, who is drawn twice as big as in the game. */
const HERO_HALF = 12;

/** Where the parts of the login scene are on a screen this big, all in art pixels. */
export function layOutLogin(width: number, height: number) {
  const form = Math.min(FORM.max, Math.max(FORM.min, Math.floor(width / 2) - FORM.gap));
  /** The left edge of the form. Before it is the well, with the Bies behind. */
  const free = width - FORM.margin - form;
  const centre = Math.floor(free / 2);
  const missing = Math.max(0, FULL_HEIGHT - height);
  /** From the scene as it is composed down to the screen. The ground gives way a little. */
  const down = height - FULL_HEIGHT + Math.min(10, Math.round(missing / 7));
  const room = centre - HERO_HALF;
  const near = Math.min(HERO.max, room - HERO_GAP);
  return {
    free,
    centre,
    down,
    /** The middle of the moon, whole even on the lowest screen. */
    moon: Math.max(56, 104 + down),
    logo: Math.floor(free + form / 2),
    /** How far from the well the heroes stand on both sides. */
    heroes: near >= HERO.min ? [near, near + HERO_GAP] : [Math.min(HERO.max, room)],
    /** Between the well and the form, as far as there is room. */
    chapel: Math.min(78, Math.max(50, free - 20 - centre)),
  };
}
