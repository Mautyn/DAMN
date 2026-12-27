import type { ClassId } from './character.js';
import { elixirOf, type Elixir, type Elixirs } from './elixir.js';
import {
  MODELS,
  SETS,
  TIER_NAMES,
  type Model,
  traitOf,
  type SetId,
  type Trait,
} from './itemModels.js';
import type { SpecialId } from './special.js';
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
/** The backpack is as many pages as this, and the panel shows one at a time. */
export const BACKPACK_PAGES = 3;
export const PAGE_SLOTS = 8;
export const BACKPACK_SLOTS = BACKPACK_PAGES * PAGE_SLOTS;
/** How many positions a character carries. */
export const POSITIONS = ITEM_KINDS.length + BACKPACK_SLOTS;
/** The chest in the vault, which all characters of an account share. It has pages too. */
export const FREE_STORAGE_PAGES = 6;
/** With those that can be bought, see `chestPages`. */
export const STORAGE_PAGES = 9;
export const STORAGE_PAGE_SLOTS = 24;
export const STORAGE_SLOTS = STORAGE_PAGES * STORAGE_PAGE_SLOTS;
/** The positions of the chest follow those a character carries. All of them fit in one byte. */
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
  /** What a class item does on top of the usual effect. All but the basic ones have one. */
  special?: SpecialId;
  /** The set of collector items it belongs to. */
  set?: SetId;
}

/** How many tiers better than a basic item one of this rarity is. */
const RARITY_TIERS: Record<Rarity, number> = { basic: 0, rare: 3, collector: 5 };

const createItems = ({ id, tiers: [from, to], trait, ...model }: Model): Item[] =>
  Array.from({ length: to - from + 1 }, (_, i) => {
    const tier = from + i;
    const name = model.rarity === 'basic' ? `${TIER_NAMES[tier]} ${model.name}` : model.name;
    return {
      ...model,
      id: `${id ?? model.type}-${tier}`,
      name,
      tier,
      ...(trait && { trait: traitOf(trait, tier + RARITY_TIERS[model.rarity]) }),
    };
  });

/** Every item in the game, by its ID. */
export const ITEMS: ReadonlyMap<string, Item> = new Map(
  MODELS.flatMap(createItems).map((item) => [item.id, item]),
);

/** Whatever has a place in the backpack and the chest. */
export type Carriable = Item | Elixir;

/** Finds an item or an elixir by its ID. */
export const carriableOf = (id: string): Carriable | undefined => ITEMS.get(id) ?? elixirOf(id);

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
export const fits = (item: Carriable, position: number, classId: ClassId) =>
  Number.isInteger(position) &&
  position >= 0 &&
  position < ALL_POSITIONS &&
  (!isEquipped(position) ||
    (item.kind !== 'elixir' &&
      ITEM_KINDS[position] === item.kind &&
      (item.class ?? classId) === classId));

/** The items a character wears. Whatever is missing works like a class item or weapon of tier 0. */
export type Equipment = Partial<Record<ItemKind, Item>>;

/** Picks the equipped items out of everything a character carries. */
export function equipmentOf(carried: readonly (Carriable | null | undefined)[]): Equipment {
  const equipment: Equipment = {};
  ITEM_KINDS.forEach((kind, position) => {
    const item = carried[position];
    if (item && item.kind !== 'elixir') equipment[kind] = item;
  });
  return equipment;
}

/** The tier an item is as strong as. */
export const powerOf = (item: Item | undefined) =>
  item ? item.tier + RARITY_TIERS[item.rarity] : 0;

/** Every tier adds more than the one before: 1 on the first ones and about 3 on the last ones. */
const rise = (power: number) => power * (1 + power / 15);

/** What an item adds to the stats, without its trait. */
export const armourDefence = (armour: Item | undefined) =>
  armour ? Math.round((1 + 2 * rise(powerOf(armour))) * (armour.share ?? 1)) : 0;
export const ringHealth = (ring: Item | undefined) =>
  ring ? Math.round((10 + 12 * rise(powerOf(ring))) * (ring.share ?? 1)) : 0;

/** How many parts of a set a character wears. */
export const partsWorn = (equipment: Equipment, set: SetId) =>
  Object.values(equipment).filter((item) => item.set === set).length;

/** What sets the equipped items apart, and the bonuses of the sets they make up. */
function findTraits(equipment: Equipment): Trait[] {
  const items = ITEM_KINDS.flatMap((kind) => equipment[kind] ?? []);
  const sets = new Set(items.flatMap(({ set }) => set ?? []));
  return [
    ...items.flatMap(({ trait }) => trait ?? []),
    ...[...sets].flatMap((set) =>
      SETS[set].bonuses
        .filter(({ parts }) => partsWorn(equipment, set) >= parts)
        .map(({ trait }) => trait),
    ),
  ];
}

/** Every tick asks for them many times, and equipment is replaced on every change, never modified. */
const knownTraits = new WeakMap<Equipment, Trait[]>();
function traitsOf(equipment: Equipment) {
  let traits = knownTraits.get(equipment);
  if (!traits) knownTraits.set(equipment, (traits = findTraits(equipment)));
  return traits;
}

type Multiplier = 'regeneration' | 'health' | 'fireRate' | 'damage';
const productOf = (equipment: Equipment, name: Multiplier) =>
  traitsOf(equipment).reduce((product, trait) => product * (trait[name] ?? 1), 1);

type Share = 'healOnKill' | 'manaOnKill' | 'healOnHits';
const sumOf = (equipment: Equipment, name: Share) =>
  traitsOf(equipment).reduce((sum, trait) => sum + (trait[name] ?? 0), 0);

/**
 * The stats of a character with its equipment and the elixirs it has drunk. Like `statsOf`, safe for
 * predicting walking.
 */
export function equippedStats(
  classId: ClassId,
  level: number,
  equipment: Equipment,
  elixirs?: Elixirs,
): Stats {
  const stats = statsOf(classId, level, elixirs);
  stats.defence += armourDefence(equipment.armour);
  stats.hp += ringHealth(equipment.ring);
  for (const { stats: bonus } of traitsOf(equipment))
    for (const name of Object.keys(bonus ?? {}) as (keyof Stats)[])
      stats[name] += bonus?.[name] ?? 0;
  stats.hp = Math.round(stats.hp * productOf(equipment, 'health'));
  return stats;
}

/** The weapon a character shoots with. Its tier counts separately, in `playerDamage`. */
export const weaponOf = (classId: ClassId, { weapon }: Equipment): Weapon => ({
  ...WEAPONS[classId],
  ...weapon?.trait?.weapon,
});

/** How many times faster a character heals by itself. */
export const regenerationOf = (equipment: Equipment) => productOf(equipment, 'regeneration');

/** The multiplier of the fire rate. */
export const fireRateOf = (equipment: Equipment) => productOf(equipment, 'fireRate');

/** The multiplier of all damage dealt. */
export const damageOfEquipment = (equipment: Equipment) => productOf(equipment, 'damage');

/** The part of the full HP that a character regains for a kill. */
export const healOnKillOf = (equipment: Equipment) => sumOf(equipment, 'healOnKill');

/** The part of the full mana that a character regains for a kill. */
export const manaOnKillOf = (equipment: Equipment) => sumOf(equipment, 'manaOnKill');

/** The part of the full HP that a character regains for every `HITS_TO_HEAL`th hit. */
export const healOnHitsOf = (equipment: Equipment) => sumOf(equipment, 'healOnHits');

/** Whether the class item of a character pushes monsters away. */
export const makesWave = (equipment: Equipment) => traitsOf(equipment).some(({ wave }) => wave);
