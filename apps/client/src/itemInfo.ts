import {
  armourDefence,
  CLASS_ITEMS,
  classItemEffect,
  playerDamage,
  powerOf,
  ringHealth,
  weaponOf,
  type ClassId,
  type Item,
  type ItemKind,
} from '@damn/shared';
import type { AnimationName } from './atlas.js';
import type { ItemDescription, SlotContent } from './ui/components.js';

const PICTURES: Record<ItemKind, string> = {
  weapon: 'weapons',
  classItem: 'class-items',
  armour: 'gear',
  ring: 'gear',
};
/** At this attack a weapon deals exactly its own damage. */
const NEUTRAL_ATTACK = 25;

/** What a slot shows. A test checks that every picture exists. */
export const slotContent = ({ name, kind, type, rarity }: Item): SlotContent => ({
  name,
  rarity,
  icon: `ui/${PICTURES[kind]}/${type}` as AnimationName,
});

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

/** Describes an item. With `compare` it shows the difference from `worn`, or from nothing. */
export function describeItem(
  item: Item,
  classId: ClassId,
  { compare, worn }: { compare: boolean; worn?: Item },
): ItemDescription {
  const wearer = item.class ?? classId;
  const before = numbersOf(item.kind, worn, wearer);
  const effects = [
    ...(item.kind === 'classItem'
      ? [classItemEffect(wearer), `Costs ${CLASS_ITEMS[wearer].mana} mana`]
      : []),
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
  };
}
