/** What makes a deeper level worse. They add up on the way down. */
export const CURSE_IDS = [
  'thirst',
  'silence',
  'darkness',
  'open-wounds',
  'frailty',
  'haste',
  'swarm',
  'last-breath',
] as const;
export type CurseId = (typeof CURSE_IDS)[number];

export interface Curse {
  /** Comes after "Curse of". */
  name: string;
  /** What players read about it. */
  text: string;
}

export const CURSES: Record<CurseId, Curse> = {
  thirst: { name: 'Thirst', text: 'Potions restore half as much' },
  silence: { name: 'Silence', text: 'Mana comes back half as fast' },
  darkness: { name: 'Darkness', text: 'You see half as far' },
  'open-wounds': { name: 'Open Wounds', text: 'Wounds do not heal by themselves' },
  frailty: { name: 'Frailty', text: 'You take 20% more damage' },
  haste: { name: 'Haste', text: 'Monsters are 20% faster' },
  swarm: { name: 'the Swarm', text: 'No room is empty, and more elites wait' },
  'last-breath': { name: 'the Last Breath', text: 'Monsters burst when they die' },
};
/** The part of a potion that works under `thirst`, and of the mana that comes back in `silence`. */
export const CURSED_SHARE = 0.5;
/** The multiplier of the damage a player takes under `frailty`. */
export const FRAILTY = 1.2;
/** The multiplier of the speed of monsters under `haste`. */
export const HASTE = 1.2;
/** The multiplier of how far a player sees in `darkness`. */
export const DARKNESS = 0.5;
