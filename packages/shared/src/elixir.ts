import type { ClassId } from './character.js';
import type { Stats } from './stats.js';

/**
 * Elixirs, see docs/GDD.md. Each one raises a stat of the character who drinks it forever. They lie
 * in the backpack and the chest like items, but cannot be equipped.
 */

export interface Elixir {
  /** Stored in the database like that of an item, so it must never change. */
  id: string;
  name: string;
  kind: 'elixir';
  /** Also the name of the picture. */
  stat: keyof Stats;
  /** What one adds to the stat. */
  amount: number;
}

const elixir = (stat: keyof Stats, name: string, amount: number): Elixir => ({
  id: `elixir-${stat}`,
  name: `Elixir of ${name}`,
  kind: 'elixir',
  stat,
  amount,
});

export const ELIXIRS: Record<keyof Stats, Elixir> = {
  hp: elixir('hp', 'Health', 10),
  mana: elixir('mana', 'Mana', 5),
  attack: elixir('attack', 'Attack', 1),
  defence: elixir('defence', 'Defence', 1),
  speed: elixir('speed', 'Speed', 0.05),
  dexterity: elixir('dexterity', 'Dexterity', 1),
};
/** The order in which their numbers travel. */
export const ELIXIR_STATS = Object.keys(ELIXIRS) as (keyof Stats)[];

/** How many elixirs of each stat a character has drunk. None when missing. */
export type Elixirs = Readonly<Partial<Record<keyof Stats, number>>>;

/** How many of each a character can drink. Every class has 100, most of them for what it is good at. */
export const ELIXIR_LIMITS: Record<ClassId, Record<keyof Stats, number>> = {
  warrior: { hp: 25, mana: 10, attack: 25, defence: 17, speed: 7, dexterity: 16 },
  welldigger: { hp: 35, mana: 12, attack: 15, defence: 20, speed: 8, dexterity: 10 },
  archer: { hp: 14, mana: 14, attack: 20, defence: 12, speed: 14, dexterity: 26 },
  shade: { hp: 14, mana: 12, attack: 20, defence: 12, speed: 16, dexterity: 26 },
  mage: { hp: 14, mana: 22, attack: 26, defence: 10, speed: 12, dexterity: 16 },
  herbalist: { hp: 22, mana: 26, attack: 16, defence: 12, speed: 12, dexterity: 12 },
};

/** Whether a character that has drunk these can drink one more of this stat. */
export const canDrink = (classId: ClassId, drunk: Elixirs, stat: keyof Stats) =>
  (drunk[stat] ?? 0) < ELIXIR_LIMITS[classId][stat];

/** Finds an elixir by its ID. */
export const elixirOf = (id: string) => Object.values(ELIXIRS).find((elixir) => elixir.id === id);
