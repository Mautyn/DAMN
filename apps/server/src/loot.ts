import {
  ITEM_KINDS,
  itemsFor,
  partsOf,
  MAX_TIER,
  TICKS_PER_SECOND,
  type ClassId,
  type Item,
  type MonsterRank,
  type SetId,
  type Vector,
} from '@damn/shared';

/** What monsters leave behind and how it lies on the ground. See docs/GDD.md. */

interface Chances {
  /** Of a basic item. */
  basic: number;
  /** Of a rare item, on top of the basic one. Luck lowers only this. */
  rare: number;
  /** Whether the basic item is always of the best tier the monster can drop. */
  best: boolean;
}

export const LOOT: Record<MonsterRank, Chances> = {
  regular: { basic: 0.1, rare: 0, best: false },
  elite: { basic: 0.5, rare: 0.03, best: false },
  /** For each of the `CHEST_ROLLS`. */
  miniboss: { basic: 1, rare: 0.05, best: true },
  boss: { basic: 1, rare: 0.2, best: true },
  leader: { basic: 0.35, rare: 0.015, best: false },
  minion: { basic: 0.04, rare: 0, best: false },
};
/** How many times the loot of a miniboss is rolled for each player. */
export const CHEST_ROLLS = 2;
/** Of one part of the set of a boss. Luck lowers it too. */
export const COLLECTOR_CHANCE = 0.05;
/** How often an item is of the best tier the monster can drop. Otherwise it is one below. */
export const BEST_TIER_CHANCE = 0.6;

/** The best tier that monsters of this level drop. */
export const bestTier = (level: number) => Math.min(MAX_TIER, Math.max(1, Math.round(0.3 * level)));

/**
 * Rolls the loot of one player for one monster. Every item suits the player's class, and all that
 * do are equally likely. `luck` is in
 * percent, like in `Progress`.
 */
export function rollLoot(
  monster: { rank: MonsterRank; level: number; set?: SetId },
  player: { class: ClassId; luck: number },
  random: () => number = Math.random,
): Item[] {
  const { basic, rare, best } = LOOT[monster.rank];
  const loot: Item[] = [];
  const roll = (rarity: 'basic' | 'rare', isBest: boolean) => {
    const kind = ITEM_KINDS[Math.floor(random() * ITEM_KINDS.length)] ?? 'weapon';
    const top = bestTier(monster.level);
    const tier = isBest || random() < BEST_TIER_CHANCE ? top : top - 1;
    const items = itemsFor(player.class, kind, tier, rarity);
    const item = items[Math.floor(random() * items.length)];
    if (item) loot.push(item);
  };
  if (random() < basic) roll('basic', best);
  if (random() < (rare * player.luck) / 100) roll('rare', best);
  if (monster.set && random() < (COLLECTOR_CHANCE * player.luck) / 100) {
    const parts = partsOf(monster.set, player.class);
    const part = parts[Math.floor(random() * parts.length)];
    if (part) loot.push(part);
  }
  return loot;
}

/** An item on the ground, which only its owner can see and pick up. */
export interface Drop extends Vector {
  /** Within the instance. */
  id: number;
  /** The ID of this copy of the item in the database, also before it gets there. */
  itemId: string;
  item: Item;
  /** The tick at which it disappears. */
  expires: number;
}

const DROP_TICKS = 120 * TICKS_PER_SECOND;
/** With more on the ground the oldest ones disappear. */
export const MAX_DROPS = 20;
/** A little more than on the client, because the player walks on while the message travels. */
const REACH = 2.5;

/** Whoever items lie on the ground for. The list is replaced on every change, never modified. */
interface Owner extends Vector {
  drops: readonly Drop[];
}

/** Puts an item on the ground for its owner. */
export function addDrop(
  owner: Owner,
  { x, y }: Vector,
  item: Item,
  id: number,
  tick: number,
  itemId: string = crypto.randomUUID(),
) {
  const drop = { id, itemId, item, x, y, expires: tick + DROP_TICKS };
  owner.drops = [...owner.drops, drop].slice(-MAX_DROPS);
}

/** Removes what has been lying around for too long. */
export function expireDrops(owner: Owner, tick: number) {
  if (owner.drops.some(({ expires }) => expires <= tick))
    owner.drops = owner.drops.filter(({ expires }) => expires > tick);
}

/** Finds an item that its owner can reach. */
export const reachableDrop = ({ drops, x, y }: Owner, id: number) =>
  drops.find((drop) => drop.id === id && Math.hypot(drop.x - x, drop.y - y) <= REACH);
