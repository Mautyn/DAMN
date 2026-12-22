/** Potions, see docs/GDD.md. A character carries them apart from its items, as two numbers. */

export type PotionKind = 'health' | 'mana';

export interface Potion {
  /** Travels in place of the ID of an item, so it must differ from all of them. */
  id: string;
  name: string;
  kind: 'potion';
  restores: PotionKind;
  /** The part of the full health or mana that one gives back. */
  share: number;
}

export const POTIONS: Record<PotionKind, Potion> = {
  health: {
    id: 'potion-health',
    name: 'Health Potion',
    kind: 'potion',
    restores: 'health',
    share: 0.4,
  },
  mana: { id: 'potion-mana', name: 'Mana Potion', kind: 'potion', restores: 'mana', share: 0.5 },
};
export const POTION_KINDS = Object.keys(POTIONS) as PotionKind[];

/** How many of each kind a character can carry. */
export const MAX_POTIONS = 6;
/** Seconds between two potions of any kind. */
export const POTION_PAUSE = 1;

/** Finds a potion by its ID. */
export const potionOf = (id: string) => Object.values(POTIONS).find((potion) => potion.id === id);
