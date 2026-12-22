/** Character slots and classes, see docs/GDD.md. */

export const CHARACTER_SLOTS = 3;

/** `role` and `itemEffect` say in a few words how the class and its class item work. */
export const CLASSES = [
  {
    id: 'warrior',
    name: 'Warrior',
    role: 'Melee damage with a sword',
    itemEffect: 'Faster attacks and movement',
  },
  {
    id: 'welldigger',
    name: 'Welldigger',
    role: 'A tank with a piercing pickaxe',
    itemEffect: 'Draws monsters to you',
  },
  {
    id: 'archer',
    name: 'Archer',
    role: 'The longest range, with a bow',
    itemEffect: 'A slowing rain of arrows',
  },
  {
    id: 'shade',
    name: 'Shade',
    role: 'A fast assassin with daggers',
    itemEffect: 'Invisible to monsters',
  },
  {
    id: 'mage',
    name: 'Mage',
    role: 'Area damage with a staff, but frail',
    itemEffect: 'An explosion and fire',
  },
  {
    id: 'herbalist',
    name: 'Herbalist',
    role: 'Support with a wand',
    itemEffect: 'Heals you and your allies',
  },
] as const;

export type ClassId = (typeof CLASSES)[number]['id'];

export const classOf = (id: ClassId) => CLASSES.find((entry) => entry.id === id) ?? CLASSES[0];

export interface Character {
  id: number;
  /** 1 to `CHARACTER_SLOTS`. */
  slot: number;
  class: ClassId;
  name: string;
  level: number;
  points: number;
}

/** What a character has achieved. The server keeps it in memory during play and saves it. */
export interface Progress {
  level: number;
  /** Towards the next level. */
  xp: number;
  points: number;
  /** The multiplier on drop chances, in whole percent: 50 to 100. */
  luck: number;
  /** How many it carries, up to `MAX_POTIONS`. */
  healthPotions: number;
  manaPotions: number;
}

/** What a new character starts with, the same as the defaults in the database. */
export const newProgress = (): Progress => ({
  level: 1,
  xp: 0,
  points: 0,
  luck: 100,
  healthPotions: 2,
  manaPotions: 2,
});

export const isClassId = (value: unknown): value is ClassId =>
  CLASSES.some(({ id }) => id === value);

/** Explains what is wrong with the name of a new character, or returns null. */
export function checkCharacterName(name: string): string | null {
  return /^[a-z0-9_-]{3,16}$/i.test(name)
    ? null
    : 'A name has 3 to 16 characters: letters, digits, "_" and "-".';
}
