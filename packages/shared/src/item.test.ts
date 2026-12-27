import { expect, test } from 'vitest';
import { CLASSES, type ClassId } from './character.js';
import {
  damageOfEquipment,
  equipmentOf,
  equippedStats,
  fireRateOf,
  fits,
  healOnHitsOf,
  healOnKillOf,
  ITEM_KINDS,
  itemFor,
  itemsFor,
  ITEMS,
  ALL_POSITIONS,
  makesWave,
  manaOnKillOf,
  partsOf,
  partsWorn,
  powerOf,
  type Equipment,
  regenerationOf,
  startingItems,
  weaponOf,
} from './item.js';
import { fireRate, monsterDefence, playerDamage, reduceDamage } from './formulas.js';
import { MAX_TIER, MODELS, SETS, type SetId } from './itemModels.js';
import { TileMap } from './map.js';
import { MAX_MONSTER_SPEED, MONSTERS } from './monster.js';
import { TICKS_PER_SECOND } from './movement.js';
import { Flight, volley } from './projectile.js';
import { MAX_LEVEL, statsOf, statLimits } from './stats.js';
import { WEAPONS } from './weapon.js';

test('every class has basic and rare items of each kind and tier', () => {
  for (const { id } of CLASSES)
    for (const kind of ITEM_KINDS)
      for (let tier = 0; tier <= MAX_TIER; tier++)
        for (const rarity of ['basic', 'rare'] as const) {
          const items = itemsFor(id, kind, tier, rarity);
          expect(items[0]).toBe(itemFor(id, kind, tier, rarity));
          // From the first zone on there is a choice of basic items.
          if (rarity === 'basic' && tier > 1) expect(items.length).toBeGreaterThan(1);
          for (const item of items) {
            expect(item).toMatchObject({ kind, tier, rarity });
            expect([null, id]).toContain(item.class);
            expect(ITEMS.get(item.id)).toBe(item);
          }
        }
});

test('no two items share an ID, and all have a name and a picture of their own', () => {
  const count = MODELS.reduce((sum, { tiers: [from, to] }) => sum + to - from + 1, 0);
  expect(ITEMS.size).toBe(count);
  expect(new Set(MODELS.map(({ name }) => name)).size).toBe(MODELS.length);
  for (const { name } of ITEMS.values()) expect(name).not.toContain('undefined');
});

test('items that players already own keep working', () => {
  const types = MODELS.filter(({ id }) => id).map(({ type }) => type);
  expect(types.toSorted()).toEqual(
    // The items of the first release, which had tiers 0 to 6.
    [
      ...['armour', 'bow', 'censer', 'cloak', 'daggers', 'horn', 'lantern', 'pickaxe', 'quiver'],
      ...['ring', 'staff', 'sword', 'tome', 'wand'],
    ],
  );
  for (const type of types)
    for (let tier = 0; tier <= 6; tier++) {
      expect(ITEMS.get(`${type}-${tier}`)).toMatchObject({ type, tier, rarity: 'basic' });
      expect(ITEMS.get(`rare-${type}-${tier}`)).toMatchObject({ type, tier, rarity: 'rare' });
    }
});

test('every weapon is about as strong as the plainest one of its class', () => {
  for (const item of ITEMS.values()) {
    if (item.kind !== 'weapon' || !item.class) continue;
    const { class: classId, tier } = item;
    const level = Math.max(1, tier / 0.3);
    /** Damage per second when everything hits one target. */
    const strength = (weapon: typeof item | undefined) => {
      const { damage, projectiles, rate } = weaponOf(classId, { weapon });
      const { attack, dexterity } = equippedStats(classId, level, { weapon });
      const hit = reduceDamage(playerDamage(damage, tier, attack), monsterDefence(level));
      return hit * projectiles * fireRate(rate, dexterity);
    };
    const ratio = strength(item) / strength(undefined);
    expect(ratio, item.id).toBeGreaterThan(0.75);
    expect(ratio, item.id).toBeLessThan(1.5);
  }
});

test('an item can be equipped only in its own slot and by its own class', () => {
  const bow = itemFor('archer', 'weapon', 1, 'basic');
  const positions = (classId: 'archer' | 'mage') =>
    Array.from({ length: ALL_POSITIONS + 2 }, (_, i) => i - 1).filter((i) => fits(bow, i, classId));
  // The backpack and the chest take anything.
  const anywhere = Array.from({ length: ALL_POSITIONS - ITEM_KINDS.length }, (_, i) => i + 4);
  expect(positions('archer')).toEqual([0, ...anywhere]);
  expect(positions('mage')).toEqual(anywhere);
  expect(fits(itemFor('archer', 'ring', 1, 'basic'), 3, 'mage')).toBe(true);
});

test('only equipped items count', () => {
  const armour = itemFor('mage', 'armour', 3, 'basic');
  expect(equipmentOf([null, undefined, armour, null, armour])).toEqual({ armour });
  expect(equipmentOf([null, null, null, null, armour])).toEqual({});
});

test('a better tier, a rare item and a whole set each make a player much stronger', () => {
  /** Damage per second against a monster of the highest level. */
  const strength = (id: ClassId, equipment: Equipment) => {
    const { damage, projectiles, rate } = weaponOf(id, equipment);
    const { attack, dexterity } = equippedStats(id, MAX_LEVEL, equipment);
    const power = playerDamage(damage, powerOf(equipment.weapon), attack);
    const hit = reduceDamage(power * damageOfEquipment(equipment), monsterDefence(MAX_LEVEL));
    return hit * projectiles * fireRate(rate, dexterity) * fireRateOf(equipment);
  };
  for (const { id } of CLASSES) {
    const dressed = (tier: number, rarity: 'basic' | 'rare') =>
      equipmentOf(ITEM_KINDS.map((kind) => itemFor(id, kind, tier, rarity)));
    const usual = strength(id, dressed(MAX_TIER, 'basic'));
    expect(usual / strength(id, dressed(MAX_TIER - 1, 'basic')), id).toBeGreaterThan(1.15);
    expect(strength(id, dressed(MAX_TIER, 'rare')) / usual, id).toBeGreaterThan(1.7);
    expect(strength(id, equipmentOf(partsOf('curse', id))) / usual, id).toBeGreaterThan(3.5);
  }
});

test('nobody is so fast that a step could jump over a wall', () => {
  for (const { id } of CLASSES) {
    const best = (kind: (typeof ITEM_KINDS)[number]) =>
      Math.max(
        0,
        ...[...ITEMS.values()]
          .filter((item) => item.kind === kind && (!item.class || item.class === id))
          .map((item) => equippedStats(id, 1, { [kind]: item }).speed - statsOf(id, 1).speed),
      );
    const items = ITEM_KINDS.reduce((sum, kind) => sum + best(kind), 0);
    // The strongest effects of class items make players less than 1.5 times as fast.
    const fastest = 1.5 * (statLimits(id).full.speed + items);
    expect(fastest / TICKS_PER_SECOND, id).toBeLessThan(1);
  }
});

test('without equipment a character is as strong as its level', () => {
  for (const { id } of CLASSES) {
    expect(equippedStats(id, 7, {})).toEqual(statsOf(id, 7));
    expect(weaponOf(id, {})).toEqual(WEAPONS[id]);
    // The starting items are the ones of tier 0, which change nothing either.
    const starting = equipmentOf(startingItems(id));
    expect(equippedStats(id, 7, starting)).toEqual(statsOf(id, 7));
    expect(weaponOf(id, starting)).toEqual(WEAPONS[id]);
    expect(powerOf(starting.weapon)).toBe(0);
  }
});

test('armour and rings add more with every tier, and rare ones count as three tiers more', () => {
  const plain = statsOf('mage', 5);
  const worn = (rarity: 'basic' | 'rare', tier: number) =>
    equippedStats('mage', 5, {
      armour: itemFor('mage', 'armour', tier, rarity),
      ring: itemFor('mage', 'ring', tier, rarity),
    });
  expect(worn('basic', 0)).toMatchObject({ defence: plain.defence + 1, hp: plain.hp + 10 });
  expect(worn('basic', 6)).toMatchObject({ defence: plain.defence + 18, hp: plain.hp + 111 });
  expect(worn('basic', 15)).toMatchObject({ defence: plain.defence + 61, hp: plain.hp + 370 });
  expect(worn('rare', 3)).toMatchObject(worn('basic', 6));
});

test('traits work only while the item is equipped', () => {
  const rare = (classId: 'archer' | 'shade', kind: (typeof ITEM_KINDS)[number]) =>
    itemFor(classId, kind, 2, 'rare');
  expect(weaponOf('archer', { weapon: rare('archer', 'weapon') })).toEqual({
    ...WEAPONS.archer,
    piercing: true,
  });
  const cloak = { classItem: rare('shade', 'classItem') };
  expect(equippedStats('shade', 1, cloak).speed).toBeCloseTo(statsOf('shade', 1).speed + 0.5);
  expect(regenerationOf({ armour: rare('archer', 'armour') })).toBe(3);
  expect(healOnKillOf({ ring: rare('archer', 'ring') })).toBeCloseTo(0.05);
  expect([regenerationOf({}), healOnKillOf({})]).toEqual([1, 0]);
});

test('every weapon can hit a target straight ahead at any distance within its range', () => {
  const map = new TileMap(40, 20);
  const shooter = { x: 15, y: 10 };
  for (const item of ITEMS.values()) {
    if (item.kind !== 'weapon' || !item.class) continue;
    const weapon = weaponOf(item.class, { weapon: item });
    const flights = volley(weapon, shooter, 0).map((shot) => new Flight(map, shot));
    for (let away = 0; away <= weapon.range; away += 0.25) {
      const target = { x: shooter.x + away, y: shooter.y };
      const hits = flights.filter((flight) => flight.hit(target, 0, flight.length) !== null);
      expect(hits.length, `${item.id} at ${away}`).toBeGreaterThan(0);
    }
  }
});

test('no equipment makes anyone slower than monsters or takes all defence', () => {
  for (const { id } of CLASSES) {
    /** The worst that items can do together. */
    const worst = (stat: 'speed' | 'defence') =>
      ITEM_KINDS.reduce((sum, kind) => {
        const items = [...ITEMS.values()].filter(
          (item) => item.kind === kind && (item.class ?? id) === id,
        );
        return sum + Math.min(0, ...items.map(({ trait }) => trait?.stats?.[stat] ?? 0));
      }, statsOf(id, 1)[stat]);
    expect(worst('speed')).toBeGreaterThan(MAX_MONSTER_SPEED);
    expect(worst('defence')).toBeGreaterThanOrEqual(0);
  }
});

test('every set has one boss, and a part of each kind for every class', () => {
  const sets = new Set(MODELS.flatMap(({ set }) => set ?? []));
  expect(sets.size).toBeGreaterThan(0);
  for (const set of sets) {
    const owners = Object.values(MONSTERS).filter((species) => species.set === set);
    expect(owners).toMatchObject([{ rank: 'boss' }]);
    for (const { id } of CLASSES)
      expect(partsOf(set, id).map(({ kind }) => kind)).toEqual([...ITEM_KINDS]);
  }
});

/** Plain items marked as parts of a set, so that only its bonuses differ from no set at all. */
const wear = (set: SetId | undefined, count: number): Equipment =>
  Object.fromEntries(
    ITEM_KINDS.map((kind, i) => {
      const item = itemFor('mage', kind, 5, 'basic');
      return [kind, i < count ? { ...item, set } : item];
    }),
  );

test('a set gives its bonuses from 2 and from 4 parts, and only while they are worn', () => {
  const bonuses = (set: SetId | undefined, count: number) => {
    const equipment = wear(set, count);
    return {
      hp: equippedStats('mage', 10, equipment).hp,
      wave: makesWave(equipment),
      fireRate: fireRateOf(equipment),
      healOnHits: healOnHitsOf(equipment),
      damage: damageOfEquipment(equipment),
      manaOnKill: manaOnKillOf(equipment),
    };
  };
  const plain = bonuses(undefined, 4);
  expect(plain).toMatchObject({ wave: false, fireRate: 1, healOnHits: 0, damage: 1 });
  const two = {
    crown: { hp: Math.round(plain.hp * 1.2) },
    talons: { fireRate: 1.2 },
    curse: { damage: 1.2 },
  };
  const four = {
    crown: { wave: true, damage: 1.2 },
    talons: { healOnHits: 0.05, damage: 1.2 },
    curse: { manaOnKill: 0.15, fireRate: 1.2 },
  };
  for (const set of Object.keys(SETS) as SetId[]) {
    expect(partsWorn(wear(set, 3), set)).toBe(3);
    for (const count of [0, 1]) expect(bonuses(set, count)).toEqual(plain);
    for (const count of [2, 3]) expect(bonuses(set, count)).toEqual({ ...plain, ...two[set] });
    expect(bonuses(set, 4)).toEqual({ ...plain, ...two[set], ...four[set] });
  }
});

test('two parts of two sets give the smaller bonus of both', () => {
  const equipment = { ...wear('talons', 4), ...wear('curse', 2) };
  const mixed = {
    ...equipment,
    armour: wear('talons', 4).armour,
    ring: wear('talons', 4).ring,
  };
  expect(fireRateOf(mixed)).toBe(1.2);
  expect(damageOfEquipment(mixed)).toBe(1.2);
  expect(healOnHitsOf(mixed) + manaOnKillOf(mixed)).toBe(0);
});
