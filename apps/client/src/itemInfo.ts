import {
  armourDefence,
  canDrink,
  CLASS_ITEMS,
  describeSpecial,
  classOf,
  ELIXIR_LIMITS,
  fits,
  itemFor,
  MAX_LEVEL,
  partsWorn,
  playerDamage,
  powerOf,
  ringHealth,
  SETS,
  statLimits,
  weaponOf,
  type Carriable,
  type ClassId,
  type Elixir,
  type Elixirs,
  type Equipment,
  type Item,
  type ItemKind,
  type Stats,
} from '@damn/shared';
import type { AnimationName } from './atlas.js';
import atlas from './generated/atlas.json';
import type { ItemDescription, SlotContent } from './ui/components.js';

const PICTURES: Record<ItemKind, string> = {
  weapon: 'weapons',
  classItem: 'class-items',
  armour: 'gear',
  ring: 'gear',
};
/** At this attack a weapon deals exactly its own damage. */
const NEUTRAL_ATTACK = 25;

const pictureOf = ({ kind, type }: Item) => `ui/${PICTURES[kind]}/${type}` as AnimationName;

/** What a slot shows. A test checks that every picture exists. */
export function slotContent(item: Carriable): SlotContent {
  const { name } = item;
  if (item.kind === 'elixir') return { name, rarity: 'rare', icon: `ui/elixirs/${item.stat}` };
  // Items that exist in one tier only, and those of tier 0, have just the basic picture.
  const picture = pictureOf(item);
  const tiered = `${picture}-${item.tier}` as AnimationName;
  return { name, rarity: item.rarity, icon: tiered in atlas.animations ? tiered : picture };
}

/** The picture of the simplest item of a kind, whose silhouette marks its empty slot. */
export const shapeOf = (kind: ItemKind, classId: ClassId) =>
  pictureOf(itemFor(classId, kind, 0, 'basic'));

/** Whether the item in one position can go to another, where it changes places with what is there. */
export function canMove(
  items: readonly (Carriable | null)[],
  from: number,
  to: number,
  classId: ClassId,
): boolean {
  const moved = items[from];
  const swapped = items[to];
  return (
    !!moved && from !== to && fits(moved, to, classId) && (!swapped || fits(swapped, from, classId))
  );
}

/** The numbers of an item, or of an empty slot of this kind. */
function numbersOf(kind: ItemKind, item: Item | undefined, classId: ClassId) {
  switch (kind) {
    case 'weapon': {
      const { damage, projectiles, range, rate } = weaponOf(classId, { weapon: item });
      const each = playerDamage(damage, powerOf(item), NEUTRAL_ATTACK);
      return [
        { label: 'Damage', value: Math.round(each * projectiles) },
        { label: 'Shots/s', value: rate },
        { label: 'Range', value: range },
      ];
    }
    case 'classItem':
      return [{ label: 'Power', value: powerOf(item) }];
    case 'armour':
      return [{ label: 'Defence', value: armourDefence(item) }];
    case 'ring':
      return [{ label: 'Health', value: ringHealth(item) }];
  }
}

/** The set an item belongs to, with the bonuses that work now. */
function describeSet({ set }: Item, equipment: Equipment) {
  if (!set) return undefined;
  const worn = partsWorn(equipment, set);
  const { name, bonuses } = SETS[set];
  return {
    name,
    worn,
    size: Math.max(...bonuses.map(({ parts }) => parts)),
    bonuses: bonuses.map(({ parts, trait }) => ({ parts, text: trait.text, works: worn >= parts })),
  };
}

/**
 * Describes an item. With `compare` it shows the difference from what is worn in its place, and
 * with `useKey` the key that uses a class item.
 */
export function describeItem(
  item: Item,
  classId: ClassId,
  {
    compare,
    equipment,
    useKey,
  }: { compare: boolean; equipment: Equipment; useKey?: string | undefined },
): ItemDescription {
  const wearer = item.class ?? classId;
  const before = numbersOf(item.kind, equipment[item.kind], wearer);
  const effects = [
    ...(item.kind === 'classItem'
      ? [
          classOf(wearer).itemEffect,
          `Costs ${CLASS_ITEMS[wearer].mana} mana${useKey ? `, press ${useKey}` : ''}`,
        ]
      : []),
    ...(item.special ? [describeSpecial(item.special)] : []),
    ...(item.trait ? [item.trait.text] : []),
  ];
  return {
    ...slotContent(item),
    tier: item.tier,
    stats: numbersOf(item.kind, item, wearer).map((number, i) => ({
      ...number,
      equipped: compare ? before[i]?.value : undefined,
    })),
    effects,
    set: describeSet(item, equipment),
  };
}

/** A stat as the player sees it. Only speed is so small that its fraction matters. */
export const formatStat = (stat: keyof Stats, value: number) =>
  stat === 'speed' ? value.toFixed(2) : String(Math.round(value));

/** The limits of a stat of a class, in words. */
export function describeLimits(classId: ClassId, stat: keyof Stats) {
  const { base, full } = statLimits(classId);
  return `Limit on level ${MAX_LEVEL}: ${formatStat(stat, base[stat])}, with elixirs ${formatStat(stat, full[stat])}`;
}

/** Describes an elixir for a character that has already drunk these. */
export function describeElixir(
  elixir: Elixir,
  classId: ClassId,
  elixirs: Elixirs,
): ItemDescription {
  const { stat, amount } = elixir;
  return {
    ...slotContent(elixir),
    stats: [],
    effects: [
      `+${amount} ${stat === 'hp' ? 'health' : stat} forever`,
      `Drunk ${elixirs[stat] ?? 0} of ${ELIXIR_LIMITS[classId][stat]}`,
      describeLimits(classId, stat),
      ...(canDrink(classId, elixirs, stat)
        ? []
        : [`The ${classOf(classId).name} cannot drink more of these.`]),
    ],
  };
}
