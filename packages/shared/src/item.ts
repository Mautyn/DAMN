import { CLASSES, type ClassId } from './character.js';
import { MODELS, TIER_NAMES, type Model, type Trait } from './itemModels.js';
import { statsOf, type Stats } from './stats.js';
import { WEAPONS, type Weapon } from './weapon.js';

/** Items and what they do when equipped, see docs/GDD.md. The table is in `itemModels.ts`. */

export type Rarity = 'basic' | 'rare' | 'collector';

/**
 * A character carries its items in numbered positions: first the equipped ones, one position for
 * each kind, and then the backpack.
 */
export const ITEM_KINDS = ['weapon', 'classItem', 'armour', 'ring'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
export const BACKPACK_SLOTS = 8;
/** How many positions a character carries. */
export const POSITIONS = ITEM_KINDS.length + BACKPACK_SLOTS;
/** The slots of the chest in the vault, which all characters of an account share. */
export const STORAGE_SLOTS = 24;
/** The positions of the chest follow those a character carries. */
export const ALL_POSITIONS = POSITIONS + STORAGE_SLOTS;
export const isEquipped = (position: number) => position < ITEM_KINDS.length;
/** Whether the position is in the chest of the vault. */
export const isStored = (position: number) => position >= POSITIONS;

/** What kind of thing it is, shared by every copy. */
export interface Item {
  /** Stored in the database, so it must never change. */
  id: string;
  name: string;
  kind: ItemKind;
  /** Also the name of the picture. */
  type: string;
  /** The only class that can equip it, or null for everyone. */
  class: ClassId | null;
  tier: number;
  rarity: Rarity;
  /** How much of the defence or health usual for its tier it gives. Everything when missing. */
  share?: number;
  trait?: Trait;
}

<<<<<<< HEAD
interface Type {
  type: string;
  name: string;
  kind: ItemKind;
  class: ClassId | null;
  /** Its rare version. */
  rare: { name: string; trait: Trait };
}

const gear = (
  classId: ClassId,
  weapon: Omit<Type, 'kind' | 'class'>,
  classItem: Omit<Type, 'kind' | 'class'>,
): Type[] => [
  { ...weapon, kind: 'weapon', class: classId },
  { ...classItem, kind: 'classItem', class: classId },
];

const TYPES: Type[] = [
  ...gear(
    'warrior',
    {
      type: 'sword',
      name: 'Sword',
      rare: { name: 'Headsman’s Sword', trait: { text: '+1 range', weapon: { range: 4.5 } } },
    },
    {
      type: 'horn',
      name: 'War Horn',
      rare: { name: 'Horn of the Hunt', trait: { text: '+4 attack', stats: { attack: 4 } } },
    },
  ),
  ...gear(
    'welldigger',
    {
      type: 'pickaxe',
      name: 'Pickaxe',
      rare: { name: 'Gravebreaker', trait: { text: '+1 range', weapon: { range: 5.5 } } },
    },
    {
      type: 'lantern',
      name: 'Lantern',
      rare: { name: 'Corpse Light', trait: { text: '+4 defence', stats: { defence: 4 } } },
    },
  ),
  ...gear(
    'archer',
    {
      type: 'bow',
      name: 'Bow',
      rare: {
        name: 'Gallows Bow',
        trait: { text: 'Arrows pierce all targets', weapon: { piercing: true } },
      },
    },
    {
      type: 'quiver',
      name: 'Quiver',
      rare: { name: 'Raven Quiver', trait: { text: '+8 dexterity', stats: { dexterity: 8 } } },
    },
  ),
  ...gear(
    'shade',
    {
      type: 'daggers',
      name: 'Daggers',
      rare: {
        name: 'Mora’s Claws',
        trait: { text: '+10 dexterity', stats: { dexterity: 10 } },
      },
    },
    {
      type: 'cloak',
      name: 'Cloak',
      rare: { name: 'Mist Cloak', trait: { text: '+0.3 speed', stats: { speed: 0.3 } } },
    },
  ),
  ...gear(
    'mage',
    {
      type: 'staff',
      name: 'Staff',
      rare: {
        name: 'Three-Eyed Staff',
        // Just wide enough to tell them apart, so that all three can hit one target.
        trait: {
          text: 'Fires a third bolt',
          weapon: { projectiles: 3, spread: 0.025, damage: 11 },
        },
      },
    },
    {
      type: 'tome',
      name: 'Tome',
      rare: { name: 'Black Tome', trait: { text: '+5 attack', stats: { attack: 5 } } },
    },
  ),
  ...gear(
    'herbalist',
    {
      type: 'wand',
      name: 'Wand',
      rare: {
        name: 'Fern Flower Wand',
        trait: { text: 'Leaves pierce all targets', weapon: { piercing: true } },
      },
    },
    {
      type: 'censer',
      name: 'Censer',
      rare: { name: 'Widow’s Censer', trait: { text: '+30 health', stats: { hp: 30 } } },
    },
  ),
  {
    type: 'armour',
    name: 'Armour',
    kind: 'armour',
    class: null,
    rare: {
      name: 'Drowned Mail',
      trait: { text: 'You heal twice as fast', regeneration: 2 },
    },
  },
  {
    type: 'ring',
    name: 'Ring',
    kind: 'ring',
    class: null,
    rare: {
      name: 'Gravedigger’s Ring',
      trait: { text: 'A kill restores 3% health', healOnKill: 0.03 },
    },
  },
];

const createItems = ({ type, name, kind, class: classId, rare }: Type): Item[] =>
  TIER_NAMES.flatMap((word, tier) => {
    const common = { type, kind, class: classId, tier };
    return [
      { ...common, id: `${type}-${tier}`, name: `${word} ${name}`, rarity: 'basic' },
      { ...common, id: `rare-${type}-${tier}`, rarity: 'rare', ...rare },
    ];
=======
const createItems = ({ id, tiers: [from, to], ...model }: Model): Item[] =>
  Array.from({ length: to - from + 1 }, (_, i) => {
    const tier = from + i;
    const name = model.rarity === 'basic' ? `${TIER_NAMES[tier]} ${model.name}` : model.name;
    return { ...model, id: `${id ?? model.type}-${tier}`, name, tier };
>>>>>>> origin/claude/project-thread-rf1by4
  });

/** Every item in the game, by its ID. */
export const ITEMS: ReadonlyMap<string, Item> = new Map(
  MODELS.flatMap(createItems).map((item) => [item.id, item]),
);

/** The items of this kind that a class can use. There is at least one of every tier. */
export const itemsFor = (classId: ClassId, kind: ItemKind, tier: number, rarity: Rarity) =>
  [...ITEMS.values()].filter(
    (item) =>
      item.kind === kind &&
      item.tier === tier &&
      item.rarity === rarity &&
      (item.class ?? classId) === classId,
  );

/** The plainest of `itemsFor`. */
export function itemFor(classId: ClassId, kind: ItemKind, tier: number, rarity: Rarity): Item {
  const [item] = itemsFor(classId, kind, tier, rarity);
  if (!item) throw new Error(`No ${rarity} ${kind} of tier ${tier} for ${classId}`);
  return item;
}

/** What a new character has in the first two positions. */
export const startingItems = (classId: ClassId) =>
  (['weapon', 'classItem'] as const).map((kind) => itemFor(classId, kind, 0, 'basic'));

/** Whether a character of this class can have the item in this position. */
export const fits = (item: Item, position: number, classId: ClassId) =>
  Number.isInteger(position) &&
  position >= 0 &&
  position < ALL_POSITIONS &&
  (!isEquipped(position) ||
    (ITEM_KINDS[position] === item.kind && (item.class ?? classId) === classId));

/** The items a character wears. Whatever is missing works like a class item or weapon of tier 0. */
export type Equipment = Partial<Record<ItemKind, Item>>;

/** Picks the equipped items out of everything a character carries. */
export function equipmentOf(carried: readonly (Item | null | undefined)[]): Equipment {
  const equipment: Equipment = {};
  ITEM_KINDS.forEach((kind, position) => {
    const item = carried[position];
    if (item) equipment[kind] = item;
  });
  return equipment;
}

/** The tier an item is as strong as. Rare items are one tier better than basic ones. */
export const powerOf = (item: Item | undefined) =>
  item ? item.tier + (item.rarity === 'basic' ? 0 : 1) : 0;

/** What an item adds to the stats, without its trait. */
export const armourDefence = (armour: Item | undefined) =>
  armour ? Math.round((1 + 2 * powerOf(armour)) * (armour.share ?? 1)) : 0;
export const ringHealth = (ring: Item | undefined) =>
  ring ? Math.round((10 + 8 * powerOf(ring)) * (ring.share ?? 1)) : 0;

const traitsOf = (equipment: Equipment) =>
  ITEM_KINDS.flatMap((kind) => equipment[kind]?.trait ?? []);

/** The stats of a character with its equipment. Like `statsOf`, safe for predicting walking. */
export function equippedStats(classId: ClassId, level: number, equipment: Equipment): Stats {
  const stats = statsOf(classId, level);
  stats.defence += armourDefence(equipment.armour);
  stats.hp += ringHealth(equipment.ring);
  for (const { stats: bonus } of traitsOf(equipment))
    for (const name of Object.keys(bonus ?? {}) as (keyof Stats)[])
      stats[name] += bonus?.[name] ?? 0;
  return stats;
}

/** The weapon a character shoots with. Its tier counts separately, in `playerDamage`. */
export const weaponOf = (classId: ClassId, { weapon }: Equipment): Weapon => ({
  ...WEAPONS[classId],
  ...weapon?.trait?.weapon,
});

/** How many times faster a character heals by itself. */
export const regenerationOf = (equipment: Equipment) =>
  traitsOf(equipment).reduce((product, { regeneration = 1 }) => product * regeneration, 1);

/** The part of the full HP that a character regains for a kill. */
export const healOnKillOf = (equipment: Equipment) =>
  traitsOf(equipment).reduce((sum, { healOnKill = 0 }) => sum + healOnKill, 0);

/** What a class item does, in the words of the class description. */
export const classItemEffect = (classId: ClassId) =>
  CLASSES.find(({ id }) => id === classId)?.description.replace(/^.*Item: [^,]*, /, '') ?? '';
