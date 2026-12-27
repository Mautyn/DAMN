/**
 * What rare and collector class items do on top of the usual effect, see docs/GDD.md. Balance
 * changes belong in the table. Unlike the effect of the class, only damage grows with the tier.
 */

/** Around whom or what it works, and how far from there, in tiles. */
interface Reach {
  radius: number;
  /** Always around the user, also when the item is aimed at a spot. */
  aroundUser?: boolean;
}

/** Damage is a base like that of a weapon, see `playerDamage`. */
export type SpecialEffect = Reach &
  (
    | {
        /** Hurts the nearest monsters once per second for as long as the item works. */
        kind: 'bolts';
        damage: number;
        /** How many of them. All when missing. */
        targets?: number;
      }
    /** Hurts monsters at once, and may push them away like a wave. */
    | { kind: 'burst'; damage: number; pushes?: boolean }
    /** Hurts monsters at the moment when the effect ends. */
    | { kind: 'finale'; damage: number }
    /** Monsters stand still and do not attack. Bosses and minibosses are too strong for it. */
    | { kind: 'freeze'; seconds: number }
    /** Monsters take more damage from everyone. */
    | { kind: 'expose'; share: number; seconds: number }
    /** Monsters are slower for as long as the item works. */
    | { kind: 'slow'; share: number }
    /** The user and allies walk faster, as long as the item works. Radius 0 is only the user. */
    | { kind: 'haste'; share: number }
    /** Restores a part of the full HP of the user and allies. Radius 0 is only the user. */
    | { kind: 'heal'; share: number }
    /** Restores a part of the full HP of the user for every monster, up to a limit. */
    | { kind: 'leech'; share: number; most: number }
    /** Gives the user mana for every monster, up to a limit. */
    | { kind: 'mana'; amount: number; most: number }
  );

export const SPECIALS = {
  // Warrior
  hounds: { kind: 'bolts', damage: 16, radius: 5, targets: 2 },
  stampede: { kind: 'burst', damage: 36, radius: 3, pushes: true },
  thunder: { kind: 'bolts', damage: 20, radius: 6, targets: 3 },
  // Welldigger
  souls: { kind: 'leech', share: 0.04, most: 0.16, radius: 4 },
  wisps: { kind: 'haste', share: 0.3, radius: 0 },
  dragonfire: { kind: 'bolts', damage: 18, radius: 3 },
  // Archer
  ravens: { kind: 'mana', amount: 3, most: 15, radius: 2 },
  jaws: { kind: 'freeze', seconds: 1.5, radius: 2 },
  stars: { kind: 'finale', damage: 55, radius: 2 },
  // Shade
  mist: { kind: 'heal', share: 0.12, radius: 0 },
  likho: { kind: 'expose', share: 0.3, seconds: 4, radius: 4 },
  flock: { kind: 'burst', damage: 55, radius: 3 },
  // Mage
  hands: { kind: 'slow', share: 0.5, radius: 2 },
  gaze: { kind: 'freeze', seconds: 1.5, radius: 2 },
  skulls: { kind: 'bolts', damage: 22, radius: 4, targets: 3 },
  // Herbalist
  poison: { kind: 'bolts', damage: 16, radius: 3 },
  dance: { kind: 'haste', share: 0.25, radius: 5 },
  spring: { kind: 'heal', share: 0.15, radius: 5 },
  // The sets, for every class
  tide: { kind: 'slow', share: 0.5, radius: 4, aroundUser: true },
  talons: { kind: 'burst', damage: 48, radius: 3, aroundUser: true },
  curse: { kind: 'bolts', damage: 20, radius: 5, targets: 3, aroundUser: true },
} as const satisfies Record<string, SpecialEffect>;

export type SpecialId = keyof typeof SPECIALS;
/** Their order is their number in the protocol. */
export const SPECIAL_IDS = Object.keys(SPECIALS) as SpecialId[];
export const specialOf = (id: SpecialId): SpecialEffect => SPECIALS[id];

/** Who does it, for the description. */
const DOERS: Record<SpecialId, string> = {
  hounds: 'Ghost hounds bite',
  stampede: 'A stampede hurts and pushes away',
  thunder: 'Lightning strikes',
  souls: 'Lost souls restore',
  wisps: 'Wisps lead you',
  dragonfire: 'A ring of fire burns',
  ravens: 'Ravens bring',
  jaws: 'Traps hold',
  stars: 'The last star hurts',
  mist: 'The mist restores',
  likho: 'The evil eye makes',
  flock: 'A flock of ravens hurts',
  hands: 'Hands of the dead slow',
  gaze: 'The eye stops',
  skulls: 'Skulls hunt',
  poison: 'Poisonous smoke hurts',
  dance: 'The dance makes you and allies',
  spring: 'A spring restores',
  tide: 'Cold water slows',
  talons: 'Talons tear',
  curse: 'The curse burns',
};

const percent = (share: number) => `${Math.round(share * 100)}%`;

/** What it does, in a sentence made of its own numbers. */
export function describeSpecial(id: SpecialId) {
  const special = specialOf(id);
  const { radius, kind } = special;
  const within = `within ${radius} tiles${special.aroundUser ? ' of you' : ''}`;
  const doer = DOERS[id];
  switch (kind) {
    case 'bolts': {
      const { targets } = special;
      return `${doer} ${targets ? `${targets} ` : ''}monsters ${within} every second`;
    }
    case 'burst':
      return `${doer} monsters ${within}`;
    case 'finale':
      return `${doer} all monsters ${within}`;
    case 'freeze':
      return `${doer} monsters ${within} for ${special.seconds} s`;
    case 'expose':
      return `${doer} monsters ${within} take ${percent(special.share)} more damage for ${special.seconds} s`;
    case 'slow':
      return `${doer} monsters ${within} by ${percent(special.share)}`;
    case 'haste':
      return `${doer} ${percent(special.share)} faster`;
    case 'heal':
      return `${doer} ${percent(special.share)} health${radius ? ' to you and allies' : ''}`;
    case 'leech':
      return `${doer} ${percent(special.share)} health for each monster ${within}, up to ${percent(special.most)}`;
    case 'mana':
      return `${doer} ${special.amount} mana for each monster hit, up to ${special.most}`;
  }
}
