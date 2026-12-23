import { MAX_TIER, MODELS } from '@damn/shared';
import type { Sprite } from './format.js';
import { PALETTE } from './palette.js';

type Colour = keyof typeof PALETTE;

/**
 * The colours of the trim of an item, from tier 1: one for its brighter pixels and one for the
 * darker ones. They follow the names of the tiers, and neighbours are far apart. An item of tier 0
 * looks as it is drawn.
 */
const TRIM_COLOURS: readonly (readonly [bright: Colour, dark: Colour])[] = [
  ['3', '2'], // Plain: iron
  ['g', 'f'], // Sturdy: green cloth
  ['4', '3'], // Fine: steel
  ['6', 'b'], // Blessed: ivory
  ['k', 'j'], // Runed: blue
  ['s', 'r'], // Cursed: purple
  ['l', '5'], // Moonlit: pale blue
  ['5', '3'], // Silvered: silver
  ['n', 'm'], // Bloodied: red
  ['b', 'a'], // Hallowed: pale amber
  ['3', '1'], // Dread: black
  ['t', 's'], // Nightborn: lilac
  ['p', 'o'], // Wyrmforged: fire
  ['q', 'p'], // Kingly: gold
  ['h', 'g'], // Deathless: green
];
/** The trim grows with every fifth tier, up to all the pixels marked in the sprite. */
const TIERS_PER_STEP = 5;
/** Pixels at least this bright, compared with the brightest one of the trim, stay the bright ones. */
const BRIGHT = 0.7;

const brightness = (colour: string) => {
  const rgb = parseInt(PALETTE[colour as Colour].slice(1), 16);
  return 0.3 * (rgb >> 16) + 0.59 * ((rgb >> 8) & 0xff) + 0.11 * (rgb & 0xff);
};

/** Colours the marked pixels of an item for its tier. */
export function paintTier(rows: string[], trim: string[], tier: number): string[] {
  const colours = TRIM_COLOURS[tier - 1];
  if (!colours) return rows;
  const step = Math.ceil(tier / TIERS_PER_STEP);
  const isPainted = (mark = '.') => mark !== '.' && Number(mark) <= step;
  const marks = trim.join('');
  const marked = [...rows.join('')].filter((_, i) => isPainted(marks[i]));
  const limit = BRIGHT * Math.max(...marked.map(brightness));
  return rows.map((row, y) =>
    [...row]
      .map((colour, x) => {
        if (!isPainted(trim[y]?.[x])) return colour;
        return colours[brightness(colour) >= limit ? 0 : 1];
      })
      .join(''),
  );
}

/** The tiers from 1 in which there is an item with this picture. */
export const tiersOf = (type: string) =>
  Array.from({ length: MAX_TIER }, (_, i) => i + 1).filter((tier) =>
    MODELS.some(
      ({ type: other, tiers: [from, to] }) => other === type && from <= tier && tier <= to,
    ),
  );

/** A picture of every tier for all items with a trim: `sword-0` also gives `sword-1-0` and so on. */
export const withTiers = ({ frames, trims }: Sprite) =>
  new Map([
    ...frames,
    ...[...trims].flatMap(([name, trim]) => {
      const type = name.replace(/-\d+$/, '');
      const rows = frames.get(name) ?? [];
      return tiersOf(type).map(
        (tier) => [`${type}-${tier}-0`, paintTier(rows, trim, tier)] as [string, string[]],
      );
    }),
  ]);
