import { CLASSES, type ClassId } from './character.js';
import { MODELS, TIER_NAMES, type Model, type SetId, type Trait } from './itemModels.js';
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
  /** The set of collector items it belongs to. */
  set?: SetId;
}

const createItems = ({ id, tiers: [from, to], ...model }: Model): Item[] =>
  Array.from({ length: to - from + 1 }, (_, i) => {
    const tier = from + i;
    const name = model.rarity === 'basic' ? `${TIER_NAMES[tier]} ${model.name}` : model.name;
    return { ...model, id: `${id ?? model.type}-${tier}`, name, tier };
  });

/** Every item in the game, by its ID. */
export const ITEMS: ReadonlyMap<string, Item> = new Map(
  MODELS.flatMap(createItems).map((item) => [item.id, item]),
);

const found = new Map<string, readonly Item[]>();

/**
 * The items of this kind that a class can use. There is at least one of every tier. Every roll of
 * loot asks for them, so the answers are kept instead of searching the whole table again.
 */
export function itemsFor(
  classId: ClassId,
  kind: ItemKind,
  tier: number,
  rarity: Rarity,
): readonly Item[] {
  const key = [classId, kind, tier, rarity].join();
  let items = found.get(key);
  if (!items) {
    items = [...ITEMS.values()].filter(
      (item) =>
        item.kind === kind &&
        item.tier === tier &&
        item.rarity === rarity &&
        (item.class ?? classId) === classId,
    );
    found.set(key, items);
  }
  return items;
}

/** The plainest of `itemsFor`. */
export function itemFor(classId: ClassId, kind: ItemKind, tier: number, rarity: Rarity): Item {
  const [item] = itemsFor(classId, kind, tier, rarity);
  if (!item) throw new Error(`No ${rarity} ${kind} of tier ${tier} for ${classId}`);
  return item;
}

/** The parts of a set that a class can use, one of each kind. */
export const partsOf = (set: SetId, classId: ClassId) =>
  [...ITEMS.values()].filter((item) => item.set === set && (item.class ?? classId) === classId);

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
