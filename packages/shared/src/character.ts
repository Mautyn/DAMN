import type { Carriable } from './item.js';
import type { MonsterKind } from './monster.js';
import type { Nemesis } from './nemesis.js';
import type { DailyQuests } from './quest.js';
import type { Dye } from './shop.js';

/** Character slots and classes, see docs/GDD.md. */

export const CHARACTER_SLOTS = 3;

/** `role` and `itemEffect` say in a few words how the class and its class item work. */
export const CLASSES = [
  {
    id: 'warrior',
    name: 'Warrior',
    role: 'Melee damage with a sword',
    itemEffect: 'Flying blades that reach far',
  },
  {
    id: 'welldigger',
    name: 'Welldigger',
    role: 'A tank with a piercing pickaxe',
    itemEffect: 'Stones stop shots and hit back',
  },
  {
    id: 'archer',
    name: 'Archer',
    role: 'The longest range, with a bow',
    itemEffect: 'A rain of arrows and triple shots',
  },
  {
    id: 'shade',
    name: 'Shade',
    role: 'A fast assassin with daggers',
    itemEffect: 'Blink, hide, throw five daggers',
  },
  {
    id: 'mage',
    name: 'Mage',
    role: 'Area damage with a staff, but frail',
    itemEffect: 'A blast that spreads with kills',
  },
  {
    id: 'herbalist',
    name: 'Herbalist',
    role: 'Support with a wand',
    itemEffect: 'Heals allies, thorns hurt enemies',
  },
] as const;

export type ClassId = (typeof CLASSES)[number]['id'];

export const classOf = (id: ClassId) => CLASSES.find((entry) => entry.id === id) ?? CLASSES[0];

/** What the list of characters tells about each of them. */
export interface Character extends Omit<
  Progress,
  'healthPotions' | 'manaPotions' | 'quests' | 'nemesis'
> {
  id: number;
  /** 1 to `CHARACTER_SLOTS`. */
  slot: number;
  class: ClassId;
  name: string;
  /** The IDs of the equipped items by position, see `ITEM_KINDS`. */
  equipped: { position: number; item: string }[];
}

/** What a character has achieved. The server keeps it in memory during play and saves it. */
/** An item that the well holds for a character. `id` is what it will have in the database. */
export interface HeldItem {
  id: string;
  item: Carriable;
}

export interface Progress {
  level: number;
  /** Towards the next level. */
  xp: number;
  points: number;
  /** The multiplier on drop chances, in whole percent: 50 to 100. */
  luck: number;
  /** How many it carries, up to `MAX_POTIONS`. */
  healthPotions: number;
  manaPotions: number;
  deaths: number;
  /** The kinds of bosses it has defeated, each once. */
  bosses: readonly MonsterKind[];
  /** The name of the place where it was last saved, or null before that. Only for showing. */
  lastPlace: string | null;
  /** The monster that waits for its revenge, if any. Replaced on every change. */
  nemesis: Nemesis | null;
  /** The missions of the last day it played. */
  quests: DailyQuests;
  /**
   * The coins it has earned minus those it has spent, perhaps below 0. What a player can spend is
   * the sum over all characters of the account.
   */
  coins: number;
  /** The IDs of `WARES` it has bought for its account once and for all. Replaced on every change. */
  unlocks: readonly string[];
  /** The colour of its clothes, or null for the usual one. */
  dye: Dye | null;
  /**
   * What the bosses of a dungeon with others below it have left for it. The well holds that until
   * the player leaves them, and then it stays here for as long as it lies on the ground, so that
   * nothing is lost with the game. Replaced on every change.
   */
  reward: readonly HeldItem[];
  /** The first character its account has ever had. It gets help with the start. Never changes. */
  newcomer: boolean;
}

/** What a new character starts with, the same as the defaults in the database. */
export const newProgress = (): Progress => ({
  level: 1,
  xp: 0,
  points: 0,
  luck: 100,
  healthPotions: 2,
  manaPotions: 2,
  deaths: 0,
  bosses: [],
  lastPlace: null,
  nemesis: null,
  quests: { day: '', list: [] },
  coins: 0,
  unlocks: [],
  dye: null,
  reward: [],
  newcomer: false,
});

export const isClassId = (value: unknown): value is ClassId =>
  CLASSES.some(({ id }) => id === value);

/** Explains what is wrong with the name of a new character, or returns null. */
export function checkCharacterName(name: string): string | null {
  return /^[a-z0-9_-]{3,16}$/i.test(name)
    ? null
    : 'A name has 3 to 16 characters: letters, digits, "_" and "-".';
}
