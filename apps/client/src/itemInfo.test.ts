import {
  ELIXIR_LIMITS,
  ELIXIRS,
  itemFor,
  ITEMS,
  partsOf,
  POTION_KINDS,
  POTIONS,
  type Equipment,
} from '@damn/shared';
import { expect, test } from 'vitest';
import atlas from './generated/atlas.json';
import { canMove, describeElixir, describeItem, shapeOf, slotContent } from './itemInfo.js';

test('every item has a picture', () => {
  for (const item of ITEMS.values())
    expect(atlas.animations).toHaveProperty([slotContent(item).icon]);
});

test('the picture of an item tells its tier', () => {
  const icon = (tier: number, rarity: 'basic' | 'rare' = 'basic') =>
    slotContent(itemFor('warrior', 'weapon', tier, rarity)).icon;
  expect(icon(0)).toBe('ui/weapons/sword');
  expect(icon(1)).toBe('ui/weapons/sword-1');
  expect(icon(15)).toBe('ui/weapons/sword-15');
  expect(icon(2, 'rare')).toBe('ui/weapons/sword-2');
});

test('an empty slot has the shape of what the class can put there', () => {
  expect(shapeOf('weapon', 'archer')).toBe('ui/weapons/bow');
  expect(shapeOf('weapon', 'mage')).toBe('ui/weapons/staff');
  expect(shapeOf('ring', 'mage')).toBe(shapeOf('ring', 'archer'));
});

test('every potion has a picture on the panel and on the ground, and an ID of its own', () => {
  for (const kind of POTION_KINDS) {
    expect(atlas.animations).toHaveProperty([`ui/potions/${kind}`]);
    expect(atlas.animations).toHaveProperty([`objects/potions/${kind}`]);
    expect(ITEMS.has(POTIONS[kind].id)).toBe(false);
  }
});

test('every elixir has a picture', () => {
  for (const elixir of Object.values(ELIXIRS)) {
    expect(atlas.animations).toHaveProperty([slotContent(elixir).icon]);
  }
});

test('an elixir tells what it gives and how many more the character can drink', () => {
  const limit = ELIXIR_LIMITS.mage.attack;
  expect(describeElixir(ELIXIRS.attack, 'mage', { attack: 2 }).effects).toEqual([
    '+1 attack forever',
    `Drunk 2 of ${limit}`,
    `Limit on level 50: 104, with elixirs ${104 + limit}`,
  ]);
  expect(describeElixir(ELIXIRS.attack, 'mage', { attack: limit }).effects).toContain(
    'The Mage cannot drink more of these.',
  );
});

test('a weapon is compared with the equipped one', () => {
  const worn = itemFor('mage', 'weapon', 0, 'basic');
  const item = itemFor('mage', 'weapon', 1, 'rare');
  expect(describeItem(item, 'mage', { compare: true, equipment: { weapon: worn } })).toMatchObject({
    name: 'Three-Eyed Staff',
    tier: 1,
    stats: [
      { label: 'Damage', value: 55, equipped: 28 },
      { label: 'Shots/s', value: 1.6, equipped: 1.6 },
      { label: 'Range', value: 8, equipped: 8 },
    ],
    effects: ['Fires a third bolt'],
  });
});

test('an equipped item is compared with nothing, and an empty slot counts as zero', () => {
  const ring = itemFor('mage', 'ring', 2, 'basic');
  const [alone] = describeItem(ring, 'mage', { compare: false, equipment: { ring } }).stats;
  expect(alone).toEqual({ label: 'Health', value: 26, equipped: undefined });
  const [first] = describeItem(ring, 'mage', { compare: true, equipment: {} }).stats;
  expect(first?.equipped).toBe(0);
});

test('a part of a set tells which bonuses work now', () => {
  const [weapon, classItem, armour] = partsOf('crown', 'mage');
  if (!weapon) throw new Error('No part');
  const describe = (equipment: Equipment) =>
    describeItem(weapon, 'mage', { compare: true, equipment }).set;
  expect(describe({ classItem })).toMatchObject({
    name: 'Drowned Crown',
    worn: 1,
    size: 4,
    bonuses: [
      { parts: 2, text: '+10% health', works: false },
      { parts: 4, works: false },
    ],
  });
  expect(describe({ classItem, armour })?.bonuses.map(({ works }) => works)).toEqual([true, false]);
  const ring = itemFor('mage', 'ring', 2, 'basic');
  expect(describeItem(ring, 'mage', { compare: true, equipment: {} }).set).toBeUndefined();
});

test('an item moves only where it fits, together with the one it changes places with', () => {
  const staff = itemFor('mage', 'weapon', 0, 'basic');
  const better = itemFor('mage', 'weapon', 1, 'basic');
  const bow = itemFor('archer', 'weapon', 1, 'basic');
  const items = [staff, null, null, null, better, bow, null];
  const move = (from: number, to: number) => canMove(items, from, to, 'mage');
  expect(move(4, 0)).toBe(true);
  expect(move(0, 4)).toBe(true);
  expect(move(0, 6)).toBe(true);
  // Not the bow of an archer, neither moved there nor in return, and not a weapon as armour.
  expect(move(5, 0)).toBe(false);
  expect(move(0, 5)).toBe(false);
  expect(move(4, 2)).toBe(false);
  // Nothing to move, or nowhere to go.
  expect(move(6, 4)).toBe(false);
  expect(move(4, 4)).toBe(false);
});

test('a class item tells its cost, its key when it is worn, and what is special about it', () => {
  const classItem = itemFor('warrior', 'classItem', 3, 'rare');
  const effects = (useKey?: string) =>
    describeItem(classItem, 'warrior', { compare: false, equipment: { classItem }, useKey })
      .effects;
  expect(effects()).toEqual([
    'Leap in, stun and fight faster',
    'Costs 28 mana',
    'Ghost hounds bite 2 monsters within 5 tiles every second',
    '+4 attack',
  ]);
  expect(effects('Space')).toContain('Costs 28 mana, press Space');
});
