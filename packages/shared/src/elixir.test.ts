import { expect, test } from 'vitest';
import { CLASSES } from './character.js';
import { canDrink, ELIXIR_LIMITS, ELIXIR_STATS, ELIXIRS } from './elixir.js';
import { carriableOf, equippedStats, itemFor, ITEMS } from './item.js';
import { CLASS_STATS, MAX_LEVEL, statLimits, statsOf } from './stats.js';

test('every class can drink 40 elixirs, and at least one of each', () => {
  for (const { id } of CLASSES) {
    const limits = Object.values(ELIXIR_LIMITS[id]);
    expect(limits.reduce((sum, limit) => sum + limit, 0)).toBe(40);
    expect(Math.min(...limits)).toBeGreaterThan(0);
  }
});

test('an elixir raises only its own stat, on every level', () => {
  for (const stat of ELIXIR_STATS)
    for (const level of [1, 30, MAX_LEVEL]) {
      const plain = statsOf('shade', level);
      const { amount } = ELIXIRS[stat];
      expect(statsOf('shade', level, { [stat]: 3 })).toEqual({
        ...plain,
        [stat]: plain[stat] + 3 * amount,
      });
    }
});

test('the base limit is that of the highest level, and elixirs raise it up to their own limit', () => {
  for (const { id } of CLASSES) {
    const { base, full } = statLimits(id);
    for (const stat of ELIXIR_STATS) {
      expect(base[stat]).toBeCloseTo(CLASS_STATS[id][stat][1]);
      const { amount } = ELIXIRS[stat];
      expect(full[stat]).toBeCloseTo(base[stat] + ELIXIR_LIMITS[id][stat] * amount);
      // Worth the effort, but no substitute for equipment.
      expect(full[stat] / base[stat]).toBeLessThan(1.4);
    }
  }
});

test('elixirs and equipment add up', () => {
  const armour = itemFor('mage', 'armour', 5, 'basic');
  const { defence } = equippedStats('mage', 10, { armour });
  expect(equippedStats('mage', 10, { armour }, { defence: 2 }).defence).toBeCloseTo(defence + 2);
});

test('a character can drink up to the limit of its class', () => {
  const limit = ELIXIR_LIMITS.archer.dexterity;
  expect(canDrink('archer', {}, 'dexterity')).toBe(true);
  expect(canDrink('archer', { dexterity: limit - 1 }, 'dexterity')).toBe(true);
  expect(canDrink('archer', { dexterity: limit }, 'dexterity')).toBe(false);
});

test('an elixir is found by its ID, which no item has', () => {
  for (const elixir of Object.values(ELIXIRS)) {
    expect(carriableOf(elixir.id)).toBe(elixir);
    expect(ITEMS.has(elixir.id)).toBe(false);
  }
});
