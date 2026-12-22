import { itemFor, ITEMS, POTION_KINDS, POTIONS } from '@damn/shared';
import { expect, test } from 'vitest';
import atlas from './generated/atlas.json';
import { describeItem, slotContent } from './itemInfo.js';

test('every item has a picture', () => {
  for (const item of ITEMS.values())
    expect(atlas.animations).toHaveProperty([slotContent(item).icon]);
});

test('every potion has a picture on the panel and on the ground, and an ID of its own', () => {
  for (const kind of POTION_KINDS) {
    expect(atlas.animations).toHaveProperty([`ui/potions/${kind}`]);
    expect(atlas.animations).toHaveProperty([`objects/potions/${kind}`]);
    expect(ITEMS.has(POTIONS[kind].id)).toBe(false);
  }
});

test('a weapon is compared with the equipped one', () => {
  const worn = itemFor('mage', 'weapon', 0, 'basic');
  const item = itemFor('mage', 'weapon', 1, 'rare');
  expect(describeItem(item, 'mage', { compare: true, worn })).toMatchObject({
    name: 'Three-Eyed Staff',
    tier: 1,
    stats: [
      { label: 'Damage', value: 48, equipped: 28 },
      { label: 'Shots/s', value: 1.6, equipped: 1.6 },
      { label: 'Range', value: 8, equipped: 8 },
    ],
    effects: ['Fires a third bolt'],
  });
});

test('an equipped item is compared with nothing, and an empty slot counts as zero', () => {
  const ring = itemFor('mage', 'ring', 2, 'basic');
  const [alone] = describeItem(ring, 'mage', { compare: false, worn: ring }).stats;
  expect(alone).toEqual({ label: 'Health', value: 26, equipped: undefined });
  const [first] = describeItem(ring, 'mage', { compare: true }).stats;
  expect(first?.equipped).toBe(0);
});
