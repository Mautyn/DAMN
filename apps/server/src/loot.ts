import {
  CLASSES,
  ELIXIR_STATS,
  ELIXIRS,
  ITEM_KINDS,
  itemsFor,
  partsOf,
  MAX_TIER,
  POTION_KINDS,
  POTIONS,
  TICKS_PER_SECOND,
  type Carriable,
  type ClassId,
  type Difficulty,
  type Elixir,
  type HeldItem,
  type Item,
  type ItemKind,
  type MonsterRank,
  type SetId,
  type Stats,
  type Potion,
  type Progress,
  type Vector,
  type ZoneName,
} from '@damn/shared';

/** What monsters leave behind and how it lies on the ground. See docs/GDD.md. */

/** Whoever loot is rolled for. A `newcomer` finds nothing as plain as what it started with. */
export type Finder = Pick<Progress, 'luck'> &
  Partial<Pick<Progress, 'newcomer'>> & { class: ClassId };

interface Chances {
  /** Of a basic item. */
  basic: number;
  /** Of a rare item, on top of the basic one. Luck lowers only this. See also `rareChance`. */
  rare: number;
  /** Whether every item is of the best tier the monster can drop. See also `BOSS_EXTRA_TIERS`. */
  best: boolean;
  /** Of a potion, on top of the items. */
  potion: number;
  /**
   * Of an elixir, on top of everything else, in the farthest zone. See `ELIXIR_ZONES`. Bosses and
   * minibosses have `BOSS_ELIXIRS` instead.
   */
  elixir: number;
}

/** A nemesis leaves its own for the one who takes revenge, and for others those of its rank. */
export type LootSource = MonsterRank | 'nemesis';

export const LOOT: Record<LootSource, Chances> = {
  regular: { basic: 0.15, rare: 0, best: false, potion: 0.08, elixir: 0.01 },
  elite: { basic: 0.5, rare: 0.03, best: false, potion: 0.6, elixir: 0.1 },
  /** The items of a miniboss are for each of the `CHEST_ROLLS`. */
  miniboss: { basic: 1, rare: 0.05, best: true, potion: 1, elixir: 0 },
  boss: { basic: 1, rare: 0.2, best: true, potion: 1, elixir: 0 },
  leader: { basic: 0.35, rare: 0.015, best: false, potion: 0.4, elixir: 0.05 },
  mighty: { basic: 0.25, rare: 0.005, best: false, potion: 0.16, elixir: 0.02 },
  minion: { basic: 0.04, rare: 0, best: false, potion: 0.06, elixir: 0.003 },
  nemesis: { basic: 1, rare: 0.15, best: true, potion: 1, elixir: 0 },
  /** What is left at the bottom of the sack. The rest is `rollSpill`. */
  runaway: { basic: 1, rare: 0.1, best: true, potion: 1, elixir: 0.1 },
};
/** Of an item in each piece that falls out of the sack of a runaway. Otherwise it is a potion. */
export const SPILLED_ITEM_CHANCE = 0.5;
/** The groats in every piece that falls out of the sack, and in what is left of it on his death. */
export const SACK = { piece: 3, rest: 40 };
const SPILL = { basic: 1, rare: 0, best: false };
/** The zones where elixirs drop, also in their dungeons, and the part of the chances that holds there. */
export const ELIXIR_ZONES: Partial<Record<ZoneName, number>> = { Cinderlands: 0.5, Blacklands: 1 };
/**
 * What a boss or a miniboss always leaves, in every zone: an elixir of one of these stats, and with
 * the chance `second` another one, which can be of the same stat.
 */
export const BOSS_ELIXIRS: Record<Difficulty, { stats: (keyof Stats)[]; second: number }> = {
  easy: { stats: ['speed', 'dexterity'], second: 0 },
  hard: { stats: ['attack', 'defence'], second: 0.25 },
  deadly: { stats: ['hp', 'mana'], second: 0.4 },
};
/** How many times the loot of a miniboss is rolled for each player. */
export const CHEST_ROLLS = 2;
/** The same for a secret boss. */
export const SECRET_ROLLS = 2;
/** Of one part of the set of a boss. Luck lowers it too. */
export const COLLECTOR_CHANCE = 0.05;
/** How often an item is of the best tier the monster can drop. Otherwise it is one below. */
export const BEST_TIER_CHANCE = 0.6;

/** How many tiers better than `bestTier` the sure item of a boss is, so that it is an upgrade. */
export const BOSS_EXTRA_TIERS = 1;
/**
 * What every level of a boss adds to its chance of a rare item, up to `RARE_LEVELS`. It matters most
 * in the last dungeon, where no tier is left for the sure item to gain.
 */
export const BOSS_RARE_PER_LEVEL = 0.004;
const RARE_LEVELS = 50;

/** How often an item brings along a weapon or a class item for one of the other classes. */
export const OTHER_CLASS_CHANCE = 0.25;
const BOUND_KINDS = ['weapon', 'classItem'] as const;

/** The best tier that monsters of this level drop. */
export const bestTier = (level: number) => Math.min(MAX_TIER, Math.max(1, Math.round(0.3 * level)));

/** The chance of a rare item with full luck. Bosses of higher dungeons leave them more often. */
export const rareChance = (rank: LootSource, level: number, rare = LOOT[rank].rare) =>
  rank === 'boss' ? rare + BOSS_RARE_PER_LEVEL * Math.min(RARE_LEVELS, level) : rare;

/**
 * Rolls the loot of one player for one monster. Every item suits the player's class, and all that
 * do are equally likely. On top of each there can be one of the same tier and rarity for another
 * class, so the player's own class never gets less because of the others. `luck` is in percent,
 * like in `Progress`. `riches` multiplies the chances of rare items and parts of sets. A newcomer
 * gets no weapons or class items of tier 0, because every character starts with those.
 */
export function rollLoot(
  monster: { rank: LootSource; level: number; set?: SetId; riches?: number },
  player: Finder,
  random: () => number = Math.random,
  { basic, rare, best }: Pick<Chances, 'basic' | 'rare' | 'best'> = LOOT[monster.rank],
): Item[] {
  const { rank, level, set, riches = 1 } = monster;
  const loot: Item[] = [];
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const others = CLASSES.filter(({ id }) => id !== player.class);

  /** `itemsOf` lists what can drop for a class. */
  const leave = (
    kind: ItemKind,
    itemsOf: (classId: ClassId, kind: ItemKind) => readonly Item[],
  ) => {
    const item = pick(itemsOf(player.class, kind));
    if (item) loot.push(item);
    if (random() >= OTHER_CLASS_CHANCE) return;
    const other = pick(others);
    const boundKind = pick(BOUND_KINDS);
    const extra = other && boundKind && pick(itemsOf(other.id, boundKind));
    if (extra) loot.push(extra);
  };
  const roll = (rarity: 'basic' | 'rare') => {
    const kind = pick(ITEM_KINDS) ?? 'weapon';
    const top = bestTier(level);
    const extra = rank === 'boss' && rarity === 'basic' ? BOSS_EXTRA_TIERS : 0;
    const tier = best || random() < BEST_TIER_CHANCE ? Math.min(MAX_TIER, top + extra) : top - 1;
    leave(kind, (classId, wanted) => {
      const isBound = BOUND_KINDS.some((bound) => bound === wanted);
      const least = player.newcomer && isBound ? 1 : 0;
      return itemsFor(classId, wanted, Math.max(least, tier), rarity);
    });
  };

  if (random() < basic) roll('basic');
  if (random() < (rareChance(rank, level, rare) * riches * player.luck) / 100) roll('rare');
  if (set && random() < (COLLECTOR_CHANCE * riches * player.luck) / 100)
    leave(pick(ITEM_KINDS) ?? 'weapon', (classId, wanted) =>
      partsOf(set, classId).filter(({ kind }) => kind === wanted),
    );
  return loot;
}

/** Rolls the potion one player gets for a monster. Both kinds are equally likely. */
export function rollPotion(rank: LootSource, random: () => number = Math.random): Potion | null {
  if (random() >= LOOT[rank].potion) return null;
  return POTIONS[POTION_KINDS[Math.floor(random() * POTION_KINDS.length)] ?? 'health'];
}

/** How many groats something is worth that has this many on level 0. */
export const groatsAt = (level: number, groats: number) => Math.round(groats * (1 + level / 10));

/** Rolls what one player gets when something falls out of the sack of a runaway. Never nothing. */
export function rollSpill(
  level: number,
  player: Finder,
  random: () => number = Math.random,
): (Item | Potion)[] {
  if (random() < SPILLED_ITEM_CHANCE)
    return rollLoot({ rank: 'runaway', level }, player, random, SPILL);
  const potion = rollPotion('runaway', random);
  return potion ? [potion] : [];
}

/** Rolls the elixir one player gets for a monster. All are equally likely, and luck does not matter. */
export function rollElixir(
  rank: MonsterRank,
  zone: ZoneName,
  random: () => number = Math.random,
): Elixir | null {
  if (random() >= LOOT[rank].elixir * (ELIXIR_ZONES[zone] ?? 0)) return null;
  return ELIXIRS[ELIXIR_STATS[Math.floor(random() * ELIXIR_STATS.length)] ?? 'hp'];
}

/** Rolls the elixirs one player gets for a boss or a miniboss. Luck does not matter here either. */
export function rollBossElixirs(
  difficulty: Difficulty,
  random: () => number = Math.random,
): Elixir[] {
  const { stats, second } = BOSS_ELIXIRS[difficulty];
  const count = random() < second ? 2 : 1;
  return Array.from(
    { length: count },
    () => ELIXIRS[stats[Math.floor(random() * stats.length)] ?? 'hp'],
  );
}

/** An item, an elixir or a potion on the ground, which only its owner can see and pick up. */
export interface Drop extends Vector {
  /** Within the instance. */
  id: number;
  /** The ID of this copy of the item in the database, also before it gets there. */
  itemId: string;
  item: Carriable | Potion;
  /** The tick at which it disappears. */
  expires: number;
}

/**
 * Adds to what a player will get on the way out of the dungeons. It has to fit on the ground there,
 * so with too much of it basic items are left behind first.
 */
export function addReward(reward: readonly HeldItem[], items: readonly Carriable[]): HeldItem[] {
  const all = [...reward, ...items.map((item) => ({ id: crypto.randomUUID(), item }))];
  const isBasic = ({ item }: HeldItem) => item.kind !== 'elixir' && item.rarity === 'basic';
  while (all.length > MAX_DROPS) all.splice(Math.max(0, all.findIndex(isBasic)), 1);
  return all;
}

/** What is left of a reward when the well keeps half of it, at random and rounded down. */
export function halve(reward: readonly HeldItem[], random: () => number = Math.random) {
  const left = [...reward];
  while (left.length > reward.length / 2) left.splice(Math.floor(random() * left.length), 1);
  return left;
}

/** What is left of a reward on the ground, after some of it was picked up or disappeared. */
export const onGround = (reward: readonly HeldItem[], drops: readonly Drop[]) =>
  reward.filter(({ id }) => drops.some(({ itemId }) => itemId === id));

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
  item: Carriable | Potion,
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

/** Lets items wait for an owner who is away. Call it instead of `expireDrops`. */
export function keepDrops({ drops }: Owner) {
  for (const drop of drops) drop.expires++;
}

/** Finds an item that its owner can reach. */
export const reachableDrop = ({ drops, x, y }: Owner, id: number) =>
  drops.find((drop) => drop.id === id && Math.hypot(drop.x - x, drop.y - y) <= REACH);
