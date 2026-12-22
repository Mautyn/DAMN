import { itemFor, MAX_POTIONS, newProgress, POTIONS, TICKS_PER_SECOND } from '@damn/shared';
import { expect, test } from 'vitest';
import { drink } from './potions.js';
import { World } from './world.js';

function start() {
  const world = new World();
  const { instance, player } = world.join(newProgress(), 'mage');
  return { world, instance, player };
}

test('a potion gives back a part of the full health or mana', () => {
  const { world, player } = start();
  player.hp = 10;
  player.mana = 10;
  drink(player, 'health');
  expect(player.hp).toBeCloseTo(10 + 90 * POTIONS.health.share);
  // Too early for another one, of any kind.
  drink(player, 'mana');
  expect(player.mana).toBe(10);
  for (let i = 0; i < TICKS_PER_SECOND; i++) world.tick();
  player.mana = 10;
  drink(player, 'mana');
  expect(player.mana).toBeCloseTo(10 + 120 * POTIONS.mana.share);
  expect(player.progress).toMatchObject({ healthPotions: 1, manaPotions: 1 });
});

test('a potion is never wasted and never gives more than full health', () => {
  const { player } = start();
  drink(player, 'health');
  expect(player.progress.healthPotions).toBe(2);
  player.hp = 89;
  drink(player, 'health');
  expect(player.hp).toBe(90);
  expect(player.progress.healthPotions).toBe(1);
});

test('without potions nothing happens', () => {
  const { player } = start();
  player.hp = 1;
  player.progress.healthPotions = 0;
  drink(player, 'health');
  expect(player.hp).toBe(1);
  expect(player.progress.healthPotions).toBe(0);
});

test('walking over a potion picks it up, but not an item or more than fit', () => {
  const { world, instance, player } = start();
  player.progress.healthPotions = MAX_POTIONS - 1;
  const ring = itemFor('mage', 'ring', 0, 'basic');
  for (const thing of [POTIONS.health, POTIONS.health, POTIONS.mana, ring])
    instance.drop(player, player, thing);
  instance.drop(player, { x: player.x + 2, y: player.y }, POTIONS.mana);
  world.tick();
  expect(player.progress).toMatchObject({ healthPotions: MAX_POTIONS, manaPotions: 3 });
  expect(player.drops.map(({ item }) => item)).toEqual([POTIONS.health, ring, POTIONS.mana]);
});
