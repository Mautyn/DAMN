import { CURSE_IDS, type CurseId } from './curse.js';
import { DUNGEONS, type DungeonLocation } from './dungeon.js';

/**
 * Below the dungeons of the farthest zone there are more, one under another. See docs/GDD.md.
 */

/** How many of `CURSE_IDS`, from the first, are the mild ones that come before the others. */
const MILD = 4;
/** How many ways down there are to choose from. */
export const CHOICES = 3;

/** How many levels the monsters gain with every step down. */
export const DEEPER_LEVELS = 2;

/** One of the levels below a dungeon. */
export interface Descent {
  /** 0 is the dungeon that a monster opened. */
  depth: number;
  /** Of all monsters. */
  level: number;
  /** Everything that works there, in the order in which it came. */
  curses: readonly CurseId[];
}

/** The dungeon that a monster opened, or null for one with nothing below. */
export const topOf = (location: DungeonLocation): Descent | null =>
  DUNGEONS[location].zone === 'Blacklands'
    ? { depth: 0, level: DUNGEONS[location].level, curses: [] }
    : null;

/** Every dungeon can lie below another one, whatever zone it belongs to. */
const ALL = Object.keys(DUNGEONS).map((id) => Number(id) as DungeonLocation);

/** One of the ways down. */
export interface WayDown extends Descent {
  location: DungeonLocation;
  /** What comes on top of the curses so far, or null when all of them work already. */
  curse: CurseId | null;
}

/**
 * The ways down from a level, of which players choose one. Each leads to another dungeon and has a
 * curse of its own. When all curses work already, there is one way and only the monsters get
 * stronger.
 */
export function below(
  location: DungeonLocation,
  { depth, level, curses }: Descent,
  random: () => number = Math.random,
): WayDown[] {
  const shuffled = <T>(list: readonly T[]) =>
    list
      .map((item) => ({ item, order: random() }))
      .toSorted((a, b) => a.order - b.order)
      .map(({ item }) => item);
  const left = (ids: readonly CurseId[]) => shuffled(ids.filter((id) => !curses.includes(id)));
  const offered = [...left(CURSE_IDS.slice(0, MILD)), ...left(CURSE_IDS.slice(MILD))];
  const locations = shuffled(ALL.filter((other) => other !== location));
  return (offered.length > 0 ? offered.slice(0, CHOICES) : [null]).map((curse, i) => ({
    location: locations[i] ?? location,
    curse,
    depth: depth + 1,
    level: level + DEEPER_LEVELS,
    curses: curse ? [...curses, curse] : curses,
  }));
}

/** How many times its usual chance the boss of this level leaves a rare item. */
export const riches = ({ depth }: Pick<Descent, 'depth'>) => Math.min(3, 1 + 0.25 * depth);
