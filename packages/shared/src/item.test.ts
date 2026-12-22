import { expect, test } from 'vitest';
import { CLASSES } from './character.js';
import {
  equipmentOf,
  equippedStats,
  fits,
  healOnKillOf,
  ITEM_KINDS,
  itemFor,
  ITEMS,
  MAX_TIER,
  ALL_POSITIONS,
  powerOf,
  regenerationOf,
  startingItems,
  weaponOf,
} from './item.js';
import { MAX_MONSTER_SPEED } from './monster.js';
import { statsOf } from './stats.js';
import { WEAPONS } from './weapon.js';

test('every class has basic and rare items of each kind and tier', () => {
  for (const { id } of CLASSES)
    for (const kind of ITEM_KINDS)
      for (let tier = 0; tier <= MAX_TIER; tier++)
        for (const rarity of ['basic', 'rare'] as const) {
          const item = itemFor(id, kind, tier, rarity);
          expect(item).toMatchObject({ kind, tier, rarity });
          expect([null, id]).toContain(item.class);
          expect(!!item.trait).toBe(rarity === 'rare');
          expect(ITEMS.get(item.id)).toBe(item);
        }
  // 6 classes with 2 kinds each, armour and rings, in 7 tiers and 2 rarities.
  expect(ITEMS.size).toBe((6 * 2 + 2) * 7 * 2);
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

test('armour adds 2 defence per tier, rings add health, and rare ones count as a tier more', () => {
  const plain = statsOf('mage', 5);
  const worn = (rarity: 'basic' | 'rare', tier: number) =>
    equippedStats('mage', 5, {
      armour: itemFor('mage', 'armour', tier, rarity),
      ring: itemFor('mage', 'ring', tier, rarity),
    });
  expect(worn('basic', 0)).toMatchObject({ defence: plain.defence + 1, hp: plain.hp + 10 });
  expect(worn('basic', 6)).toMatchObject({ defence: plain.defence + 13, hp: plain.hp + 58 });
  expect(worn('rare', 3)).toMatchObject(worn('basic', 4));
});

test('traits work only while the item is equipped', () => {
  const rare = (classId: 'archer' | 'shade', kind: (typeof ITEM_KINDS)[number]) =>
    itemFor(classId, kind, 2, 'rare');
  expect(weaponOf('archer', { weapon: rare('archer', 'weapon') })).toEqual({
    ...WEAPONS.archer,
    piercing: true,
  });
  const cloak = { classItem: rare('shade', 'classItem') };
  expect(equippedStats('shade', 1, cloak).speed).toBeCloseTo(statsOf('shade', 1).speed + 0.3);
  expect(regenerationOf({ armour: rare('archer', 'armour') })).toBe(2);
  expect(healOnKillOf({ ring: rare('archer', 'ring') })).toBeCloseTo(0.03);
  expect([regenerationOf({}), healOnKillOf({})]).toEqual([1, 0]);
});

test('no item makes anyone slower than monsters', () => {
  for (const item of ITEMS.values())
    for (const { id } of CLASSES)
      expect(equippedStats(id, 1, { [item.kind]: item }).speed).toBeGreaterThan(MAX_MONSTER_SPEED);
});
