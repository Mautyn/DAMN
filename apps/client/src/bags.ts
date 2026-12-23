import { ITEMS, type DropState, type Item, type Rarity, type Vector } from '@damn/shared';

/** From the most common to the rarest. */
const RARITIES: readonly Rarity[] = ['basic', 'rare', 'collector'];

/** A sack on the ground with everything that lies on the same spot, apart from potions. */
export interface Bag {
  at: Vector;
  /** `id` is that of the drop. */
  items: { id: number; item: Item }[];
  /** That of the rarest item inside. */
  rarity: Rarity;
}

/** Puts items that lie on exactly the same spot into one bag. Potions are not in any. */
export function bagsOf(drops: readonly DropState[]): Bag[] {
  const bags = new Map<string, Bag>();
  for (const { id, x, y, item: itemId } of drops) {
    const item = ITEMS.get(itemId);
    if (!item) continue;
    const spot = `${x},${y}`;
    const bag = bags.get(spot) ?? { at: { x, y }, items: [], rarity: item.rarity };
    bag.items.push({ id, item });
    if (RARITIES.indexOf(item.rarity) > RARITIES.indexOf(bag.rarity)) bag.rarity = item.rarity;
    bags.set(spot, bag);
  }
  return [...bags.values()];
}
