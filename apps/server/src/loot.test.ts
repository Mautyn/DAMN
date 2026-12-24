import {
  CLASSES,
  DUNGEONS,
  ELIXIRS,
  ITEM_KINDS,
  itemFor,
  ITEMS,
  MAX_TIER,
  MIN_LUCK,
  MONSTERS,
  partsOf,
  POTIONS,
  type Item,
  type MonsterRank,
  type ZoneName,
} from '@damn/shared';
import { expect, test } from 'vitest';
import {
  addDrop,
  BEST_TIER_CHANCE,
  bestTier,
  BOSS_EXTRA_TIERS,
  expireDrops,
  LOOT,
  MAX_DROPS,
  OTHER_CLASS_CHANCE,
  rareChance,
  reachableDrop,
  rollLoot,
  rollBossElixirs,
  rollElixir,
  rollPotion,
  type Drop,
  COLLECTOR_CHANCE,
} from './loot.js';

const ROLLS = 100_000;

/** A seeded random generator (mulberry32), so that the test gives the same result every time. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function simulate(rank: MonsterRank, level: number, luck = 100, rolls = ROLLS) {
  const random = seeded(17);
  const items: Item[] = [];
  for (let i = 0; i < rolls; i++)
    items.push(...rollLoot({ rank, level }, { class: 'shade', luck }, random));
  return items;
}

/** What does not drop on top for another class. `simulate` plays a Shade. */
const isOwn = ({ class: classId }: Item) => classId === null || classId === 'shade';

/** Checks a share of `total` with a margin of 4 standard deviations. */
function expectShare(count: number, chance: number, total = ROLLS) {
  const margin = 4 * Math.sqrt((chance * (1 - chance)) / total);
  expect(Math.abs(count / total - chance)).toBeLessThanOrEqual(margin);
}

test.each([
  ['regular', 0.15, 0],
  ['elite', 0.5, 0.03],
  ['miniboss', 1, 0.05],
  ['boss', 1, 0.24],
  ['leader', 0.35, 0.015],
  ['minion', 0.04, 0],
  ['mighty', 0.25, 0.005],
] as const)('100k rolls for a %s monster match the chances', (rank, basic, rare) => {
  // The designed values, so that a change of the table has to be a decision.
  expect(LOOT[rank].basic).toBe(basic);
  expect(rareChance(rank, 10)).toBeCloseTo(rare);
  const all = simulate(rank, 10);
  const items = all.filter(isOwn);
  const basics = items.filter(({ rarity }) => rarity === 'basic');
  expectShare(basics.length, basic);
  expectShare(items.length - basics.length, rare);

  for (const kind of ITEM_KINDS)
    expectShare(items.filter((item) => item.kind === kind).length, 0.25, items.length);
  const topOf = ({ rarity }: Item) =>
    bestTier(10) + (rank === 'boss' && rarity === 'basic' ? BOSS_EXTRA_TIERS : 0);
  const best = items.filter((item) => item.tier === topOf(item)).length;
  expectShare(best, LOOT[rank].best ? 1 : BEST_TIER_CHANCE, items.length);

  // On top of that come the items for the other classes, as good and as rare as the player's own.
  const others = all.filter((item) => !isOwn(item));
  expect(OTHER_CLASS_CHANCE).toBe(0.25);
  expectShare(others.length, OTHER_CLASS_CHANCE, items.length);
  for (const { id } of CLASSES)
    expectShare(
      others.filter((item) => item.class === id).length,
      id === 'shade' ? 0 : 0.2,
      others.length,
    );
  for (const kind of ['weapon', 'classItem'])
    expectShare(others.filter((item) => item.kind === kind).length, 0.5, others.length);
  const rares = others.filter(({ rarity }) => rarity === 'rare').length;
  expectShare(rares, rare / (basic + rare), others.length);
});

test.each([
  ['regular', 0.08],
  ['leader', 0.4],
  ['minion', 0.06],
  ['mighty', 0.16],
  ['miniboss', 1],
  ['elite', 0.6],
  ['boss', 1],
] as const)('100k rolls for a %s monster match the chance of a potion', (rank, chance) => {
  const random = seeded(17);
  const potions = Array.from({ length: ROLLS }, () => rollPotion(rank, random)).filter(Boolean);
  expectShare(potions.length, chance);
  const health = potions.filter((potion) => potion === POTIONS.health).length;
  expectShare(health, 0.5, potions.length);
});

test.each([
  ['regular', 0.01],
  ['leader', 0.05],
  ['minion', 0.003],
  ['elite', 0.1],
] as const)('elixirs of a %s monster drop only in the two farthest zones', (rank, chance) => {
  const random = seeded(23);
  const count = (zone: ZoneName) =>
    Array.from({ length: ROLLS }, () => rollElixir(rank, zone, random)).filter(Boolean);
  const best = count('Blacklands');
  expectShare(best.length, chance);
  expectShare(count('Cinderlands').length, chance / 2);
  for (const zone of ['Meadows', 'Deepwood', 'Mire'] as const) expect(count(zone)).toEqual([]);
  for (const elixir of Object.values(ELIXIRS))
    expectShare(best.filter((found) => found === elixir).length, 1 / 6, best.length);
});

test.each([
  ['easy', ['speed', 'dexterity'], 0],
  ['hard', ['attack', 'defence'], 0.25],
  ['deadly', ['hp', 'mana'], 0.4],
] as const)('%s bosses always leave an elixir, sometimes two', (difficulty, stats, second) => {
  const random = seeded(29);
  const kills = Array.from({ length: ROLLS }, () => rollBossElixirs(difficulty, random));
  expect(kills.every(({ length }) => length === 1 || length === 2)).toBe(true);
  expectShare(kills.filter(({ length }) => length === 2).length, second);
  const elixirs = kills.flat();
  for (const stat of stats)
    expectShare(elixirs.filter((elixir) => elixir.stat === stat).length, 0.5, elixirs.length);
  // Two of the same stat are as likely as one of each.
  const twins = kills.filter(([one, other]) => one === other).length;
  expectShare(twins, second / 2);
});

test('every boss and miniboss has a difficulty, and nobody else', () => {
  for (const { rank, difficulty } of Object.values(MONSTERS))
    expect(difficulty !== undefined).toBe(rank === 'boss' || rank === 'miniboss');
});

test('bad luck halves the chance of rare items and leaves basic ones alone', () => {
  const items = simulate('boss', 20, 50).filter(isOwn);
  expectShare(items.filter(({ rarity }) => rarity === 'rare').length, 0.14);
  expect(items.filter(({ rarity }) => rarity === 'basic')).toHaveLength(ROLLS);
});

test('the higher the dungeon, the better the loot of its boss', () => {
  const dungeons = Object.values(DUNGEONS).toSorted((a, b) => a.level - b.level);
  const rewards = dungeons.map(({ level }) => {
    const items = simulate('boss', level, 100, 1000);
    const tiersOf = (wanted: Item['rarity']) =>
      new Set(items.filter(({ rarity }) => rarity === wanted).map(({ tier }) => tier));
    // The sure item is an upgrade, as long as there is a better tier.
    expect(tiersOf('basic')).toEqual(new Set([Math.min(MAX_TIER, bestTier(level) + 1)]));
    expect(tiersOf('rare')).toEqual(new Set([bestTier(level)]));
    return { tier: bestTier(level), rare: rareChance('boss', level) };
  });
  for (const [i, { tier, rare }] of rewards.entries()) {
    const easier = rewards[i - 1];
    if (!easier) continue;
    expect(tier).toBeGreaterThanOrEqual(easier.tier);
    expect(rare).toBeGreaterThan(easier.rare);
  }
  expect(rareChance('boss', 15)).toBeCloseTo(0.26);
  expect(rareChance('boss', 50)).toBeCloseTo(0.4);
  // Below the Blacklands only the depth makes it grow, see `riches`.
  expect(rareChance('boss', 60)).toBeCloseTo(0.4);
});

test('stronger monsters drop better tiers', () => {
  expect([1, 4, 8, 10, 15, 20, 30, 40, 50].map(bestTier)).toEqual([
    1,
    1,
    2,
    3,
    5,
    6,
    9,
    12,
    MAX_TIER,
  ]);
  expect(bestTier(60)).toBe(MAX_TIER);
  const tiers = (level: number) => new Set(simulate('elite', level).map(({ tier }) => tier));
  expect(tiers(1)).toEqual(new Set([0, 1]));
  expect(tiers(20)).toEqual(new Set([5, 6]));
});

test('the worst luck never makes a chance 0', () => {
  for (const rank of Object.keys(LOOT) as MonsterRank[]) {
    const { basic } = LOOT[rank];
    const rare = rareChance(rank, 15);
    const loot = simulate(rank, 15, MIN_LUCK).filter(isOwn);
    expect(basic).toBeGreaterThan(0);
    expectShare(loot.filter(({ rarity }) => rarity === 'basic').length, basic);
    expectShare(loot.filter(({ rarity }) => rarity === 'rare').length, rare / 2);
  }
});

test('everything that is not part of a set drops somewhere, whatever class one plays', () => {
  const found = new Set<string>();
  for (let level = 1; level <= 50; level++)
    for (const { type, rarity } of simulate('boss', level, 100, 3000))
      found.add(`${rarity} ${type}`);
  // Parts of sets come only from their own bosses.
  const all = [...ITEMS.values()].filter(({ set }) => !set);
  expect(found).toEqual(new Set(all.map(({ type, rarity }) => `${rarity} ${type}`)));
});

test('only its boss drops a set, one part in 20 fights and all parts equally often', () => {
  const crown = (luck: number, rank: MonsterRank, set?: 'crown') => {
    const random = seeded(17);
    return Array.from({ length: ROLLS }, () =>
      rollLoot({ rank, level: 15, set }, { class: 'mage', luck }, random),
    )
      .flat()
      .filter((item) => item.rarity === 'collector');
  };
  const isOwnPart = (item: Item) => [null, 'mage'].includes(item.class);
  const all = crown(100, 'boss', 'crown');
  const parts = all.filter(isOwnPart);
  expectShare(parts.length, COLLECTOR_CHANCE);
  expectShare(crown(50, 'boss', 'crown').filter(isOwnPart).length, COLLECTOR_CHANCE / 2);
  expectShare(all.length - parts.length, OTHER_CLASS_CHANCE, parts.length);
  for (const kind of ITEM_KINDS)
    expectShare(parts.filter((item) => item.kind === kind).length, 0.25, parts.length);
  expect(crown(100, 'boss')).toEqual([]);
  // The parts are of the tier of the dungeon.
  expect(new Set(all.map(({ tier }) => tier))).toEqual(new Set([bestTier(15)]));
});

test('the parts of a set are of the tier of its dungeon, for every class', () => {
  for (const { set, name } of Object.values(MONSTERS)) {
    if (!set) continue;
    const dungeon = Object.values(DUNGEONS).find(({ boss }) => MONSTERS[boss].name === name);
    for (const { id } of CLASSES) {
      const parts = partsOf(set, id);
      expect(parts.map(({ kind }) => kind).toSorted()).toEqual([...ITEM_KINDS].toSorted());
      expect(new Set(parts.map(({ tier }) => tier))).toEqual(
        new Set([bestTier(dungeon?.level ?? 0)]),
      );
    }
  }
});

const ring = itemFor('mage', 'ring', 0, 'basic');

test('only items close to their owner can be reached', () => {
  const owner = { x: 5, y: 5, drops: [] as readonly Drop[] };
  addDrop(owner, { x: 7, y: 5 }, ring, 1, 0);
  addDrop(owner, { x: 9, y: 5 }, ring, 2, 0);
  expect(reachableDrop(owner, 1)).toBe(owner.drops[0]);
  expect(reachableDrop(owner, 2)).toBeUndefined();
  expect(reachableDrop(owner, 3)).toBeUndefined();
});

test('items on the ground disappear after 2 minutes or when there are too many', () => {
  const owner = { x: 5, y: 5, drops: [] as readonly Drop[] };
  for (let id = 0; id <= MAX_DROPS; id++) addDrop(owner, owner, ring, id, id);
  expect(owner.drops).toHaveLength(MAX_DROPS);
  expect(owner.drops[0]?.id).toBe(1);
  const { drops } = owner;
  expireDrops(owner, 2400);
  expect(owner.drops).toBe(drops);
  expireDrops(owner, 2402);
  expect(owner.drops[0]?.id).toBe(3);
});

test('no monster but the boss of a set drops its parts', () => {
  const random = seeded(29);
  for (const { rank, set } of Object.values(MONSTERS)) {
    const found = new Set(
      Array.from({ length: 1000 }, () =>
        rollLoot({ rank, level: 15, set }, { class: 'mage', luck: 100 }, random),
      )
        .flat()
        .flatMap((item) => item.set ?? []),
    );
    expect([...found]).toEqual(set ? [set] : []);
  }
});

test('a newcomer finds no weapons or class items as plain as those it started with', () => {
  const roll = (newcomer: boolean) => {
    const random = seeded(17);
    const player = { class: 'shade', luck: 100, newcomer } as const;
    return Array.from({ length: ROLLS }, () =>
      rollLoot({ rank: 'elite', level: 3 }, player, random),
    ).flat();
  };
  const isBound = ({ kind }: Item) => kind === 'weapon' || kind === 'classItem';
  const usual = roll(false);
  const better = roll(true);
  expect(usual.some((item) => isBound(item) && item.tier === 0)).toBe(true);
  expect(better.filter(isBound).every(({ tier }) => tier === 1)).toBe(true);
  // It gets better items and not more of them.
  expect(better).toHaveLength(usual.length);
  // Armour and rings are new to it in any tier.
  expect(better.some((item) => !isBound(item) && item.tier === 0)).toBe(true);
});
