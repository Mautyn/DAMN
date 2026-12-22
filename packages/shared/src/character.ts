/** Character slots and classes, see docs/GDD.md. */

export const CHARACTER_SLOTS = 3;

export const CLASSES = [
  {
    id: 'warrior',
    name: 'Warrior',
    description: 'Melee damage with a sword. Item: War Horn, faster attacks and movement.',
  },
  {
    id: 'welldigger',
    name: 'Welldigger',
    description: 'A tank with a piercing pickaxe. Item: Lantern, draws monsters to you.',
  },
  {
    id: 'archer',
    name: 'Archer',
    description: 'The longest range, with a bow. Item: Quiver, a slowing rain of arrows.',
  },
  {
    id: 'shade',
    name: 'Shade',
    description: 'A fast assassin with daggers. Item: Cloak, invisible to monsters.',
  },
  {
    id: 'mage',
    name: 'Mage',
    description: 'Area damage with a staff, but frail. Item: Tome, an explosion and fire.',
  },
  {
    id: 'herbalist',
    name: 'Herbalist',
    description: 'Support with a wand. Item: Censer, heals you and your allies.',
  },
] as const;

export type ClassId = (typeof CLASSES)[number]['id'];

export interface Character {
  id: number;
  /** 1 to `CHARACTER_SLOTS`. */
  slot: number;
  class: ClassId;
  name: string;
  level: number;
  points: number;
}

export const isClassId = (value: unknown): value is ClassId =>
  CLASSES.some(({ id }) => id === value);

/** Explains what is wrong with the name of a new character, or returns null. */
export function checkCharacterName(name: string): string | null {
  return /^[a-z0-9_-]{3,16}$/i.test(name)
    ? null
    : 'A name has 3 to 16 characters: letters, digits, "_" and "-".';
}
