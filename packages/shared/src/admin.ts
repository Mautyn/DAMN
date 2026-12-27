import { ELIXIRS } from './elixir.js';
import { ITEMS, type Carriable } from './item.js';

/**
 * What an admin can do to their own character, for testing the game. Each order has one number with
 * it:
 *
 * - `level`: the level to have from now on
 * - `stats`: 1 for the highest level with every elixir the class can drink, 0 for a fresh start
 * - `immortal`: 1 to lose no more HP, 0 to lose it again
 * - `give`: the place of an item in `ADMIN_ITEMS`
 * - `travel`: a `Location`
 * - `zone`: the place of a zone in `ZONES`
 * - `boss`: the `Location` of the dungeon to whose boss to go
 */
export const ADMIN_ORDERS = [
  'level',
  'stats',
  'immortal',
  'give',
  'travel',
  'zone',
  'boss',
] as const;
export type AdminOrder = (typeof ADMIN_ORDERS)[number];

/** Everything an admin can get. */
export const ADMIN_ITEMS: readonly Carriable[] = [...ITEMS.values(), ...Object.values(ELIXIRS)];
