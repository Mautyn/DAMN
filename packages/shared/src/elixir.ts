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

/** How many of each a character can drink. Every class has 40, most of them for what it is good at. */
export const ELIXIR_LIMITS: Record<ClassId, Record<keyof Stats, number>> = {
  warrior: { hp: 10, mana: 4, attack: 10, defence: 7, speed: 3, dexterity: 6 },
  welldigger: { hp: 12, mana: 4, attack: 5, defence: 12, speed: 3, dexterity: 4 },
  archer: { hp: 5, mana: 5, attack: 8, defence: 4, speed: 6, dexterity: 12 },
  shade: { hp: 5, mana: 4, attack: 8, defence: 4, speed: 8, dexterity: 11 },
  mage: { hp: 4, mana: 10, attack: 12, defence: 3, speed: 4, dexterity: 7 },
  herbalist: { hp: 8, mana: 12, attack: 6, defence: 5, speed: 4, dexterity: 5 },
};

/** Whether a character that has drunk these can drink one more of this stat. */
export const canDrink = (classId: ClassId, drunk: Elixirs, stat: keyof Stats) =>
  (drunk[stat] ?? 0) < ELIXIR_LIMITS[classId][stat];

/** Finds an elixir by its ID. */
export const elixirOf = (id: string) => Object.values(ELIXIRS).find((elixir) => elixir.id === id);
