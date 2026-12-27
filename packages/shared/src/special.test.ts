import { expect, test } from 'vitest';
import { ITEMS } from './item.js';
import { describeSpecial, SPECIAL_IDS } from './special.js';

test('every rare and collector class item has a special, and nothing else has', () => {
  for (const { id, kind, rarity, special } of ITEMS.values())
    expect(!!special, id).toBe(kind === 'classItem' && rarity !== 'basic');
  const used = [...ITEMS.values()].flatMap(({ special }) => special ?? []);
  expect(new Set(used)).toEqual(new Set(SPECIAL_IDS));
});

test('two models of one class never have the same special', () => {
  const seen = new Map<string, string>();
  for (const { class: classId, type, special } of ITEMS.values()) {
    if (!special) continue;
    const key = `${classId} ${special}`;
    expect(seen.get(key) ?? type).toBe(type);
    seen.set(key, type);
  }
});

test('the description of a special has its numbers', () => {
  expect(describeSpecial('hounds')).toBe(
    'Ghost hounds bite 2 monsters within 5 tiles every second',
  );
  expect(describeSpecial('mist')).toBe('The mist restores 12% health');
  expect(describeSpecial('tide')).toBe('Cold water slows monsters within 4 tiles of you by 50%');
  for (const id of SPECIAL_IDS) expect(describeSpecial(id)).not.toMatch(/undefined|NaN/);
});
