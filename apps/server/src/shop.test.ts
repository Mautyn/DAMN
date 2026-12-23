import {
  chestPages,
  FREE_STORAGE_PAGES,
  Kind,
  Location,
  MAX_POTIONS,
  newProgress,
  STORAGE_PAGES,
  Tile,
  WARES,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { coinsOf, grantCoins } from './coins.js';
import { rewardKill } from './combat.js';
import { createMonster } from './monsters.js';
import { buy, unlocksOf, wear } from './shop.js';
import { World } from './world.js';

/** A player with these coins next to whoever sells there. */
function visit(location: Location, seller: Tile, coins: number) {
  const { instance, player } = new World(location).join(newProgress(), 'mage');
  const { map } = instance;
  const at = map.tiles.indexOf(seller);
  Object.assign(player, { x: (at % map.width) + 0.5, y: Math.floor(at / map.width) + 1.5 });
  grantCoins(player, coins);
  return { instance, player };
}
const wareOf = (id: string) => WARES.findIndex((ware) => ware.id === id);
const priceOf = (id: string) => WARES[wareOf(id)]?.price ?? NaN;

test('the whisperer sells potions until the player is out of coins or of room', () => {
  const price = priceOf('health-potion');
  const { instance, player } = visit(Location.town, Tile.stallMagic, price * 10);
  const { progress } = player;
  const before = progress.healthPotions;
  for (let i = 0; i < 20; i++) buy(instance, player, wareOf('health-potion'));
  expect(progress.healthPotions).toBe(MAX_POTIONS);
  expect(progress.coins).toBe(price * (10 - (MAX_POTIONS - before)));
  expect(player.mustSave).toBe(true);

  progress.coins = price - 1;
  buy(instance, player, wareOf('mana-potion'));
  expect(progress.manaPotions).toBe(newProgress().manaPotions);
});

test('nothing is sold from afar or by the wrong seller', () => {
  const { instance, player } = visit(Location.town, Tile.stallMagic, 100_000);
  buy(instance, player, wareOf('dye-moss'));
  buy(instance, player, wareOf('chest-page-7'));
  buy(instance, player, 250);
  Object.assign(player, instance.startingPoint());
  buy(instance, player, wareOf('health-potion'));
  expect(player.progress.coins).toBe(100_000);
});

test('a dye is bought once and can then be worn and taken off', () => {
  const { instance, player } = visit(Location.town, Tile.stallCloth, 100_000);
  expect(wear(instance, player, 'moss')).toBe(false);
  for (let i = 0; i < 2; i++) buy(instance, player, wareOf('dye-moss'));
  expect(player.progress.coins).toBe(100_000 - priceOf('dye-moss'));
  expect(wear(instance, player, 'moss')).toBe(true);
  expect(player.progress.dye).toBe('moss');
  expect(wear(instance, player, null)).toBe(true);
  expect(player.progress.dye).toBeNull();
});

test('coins and purchases of other characters count too', () => {
  const { instance, player } = visit(Location.town, Tile.stallCloth, 0);
  Object.assign(player, { otherCoins: priceOf('dye-moss'), otherUnlocks: ['dye-bone'] });
  buy(instance, player, wareOf('dye-moss'));
  expect(coinsOf(player)).toBe(0);
  expect(player.progress.coins).toBeLessThan(0);
  expect(wear(instance, player, 'bone')).toBe(true);
});

test('pages of the chest are sold in order', () => {
  const { instance, player } = visit(Location.vault, Tile.chest, 100_000);
  buy(instance, player, wareOf('chest-page-8'));
  expect(chestPages(unlocksOf(player))).toBe(FREE_STORAGE_PAGES);
  for (const page of [7, 8, 9]) buy(instance, player, wareOf(`chest-page-${page}`));
  expect(chestPages(unlocksOf(player))).toBe(STORAGE_PAGES);
});

test('a boss always gives coins, fewer to those far above its level', () => {
  const earn = (level: number) => {
    const { player } = new World(Location.outlands).join({ ...newProgress(), level }, 'mage');
    rewardKill(player, createMonster(1, { kind: Kind['drowner-king'], x: 0, y: 0, level: 20 }));
    return player.progress.coins;
  };
  expect(earn(20)).toBe(300);
  expect(earn(50)).toBeLessThan(earn(20));
  expect(earn(50)).toBeGreaterThan(0);
});
