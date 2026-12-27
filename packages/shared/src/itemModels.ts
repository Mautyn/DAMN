import type { ClassId } from './character.js';
import type { ItemKind, Rarity } from './item.js';
import { Look, Motion } from './projectile.js';
import type { SpecialId } from './special.js';
import type { Stats } from './stats.js';
import type { Weapon } from './weapon.js';

/** The table of all items, see docs/GDD.md. Balance changes belong here. */

export const MAX_TIER = 15;
/** The words that tell the tiers of basic items apart, from tier 0. */
export const TIER_NAMES = [
  'Worn',
  'Plain',
  'Sturdy',
  'Fine',
  'Blessed',
  'Runed',
  'Cursed',
  'Moonlit',
  'Silvered',
  'Bloodied',
  'Hallowed',
  'Dread',
  'Nightborn',
  'Wyrmforged',
  'Kingly',
  'Deathless',
];

/** What makes an item different from the plainest one. Works only while it is equipped. */
export interface Trait {
  /** Shown to the player. */
  text: string;
  /** Replaces these properties of the weapon. */
  weapon?: Partial<Weapon>;
  /** Added to the stats. */
  stats?: Partial<Stats>;
  /** Multiplies natural healing. */
  regeneration?: number;
  /** The part of the full HP that a kill restores. */
  healOnKill?: number;
  /** The part of the full mana that a kill restores. */
  manaOnKill?: number;
  /** The part of the full HP that every `HITS_TO_HEAL`th hit restores. */
  healOnHits?: number;
  /** Multiplies the full HP, together with what other items add. */
  health?: number;
  /** Multiplies the fire rate. */
  fireRate?: number;
  /** Multiplies all damage, also that of the class item. */
  damage?: number;
  /** Whether using the class item pushes monsters away. */
  wave?: boolean;
}

/** See `healOnHits`. */
export const HITS_TO_HEAL = 10;

export type SetId = 'crown' | 'talons' | 'curse';
interface ItemSet {
  name: string;
  /** What wearing at least this many parts gives, on top of the parts themselves. */
  bonuses: { parts: number; trait: Trait }[];
}

/** The sets of collector items, each from one boss. */
export const SETS: Record<SetId, ItemSet> = {
  crown: {
    name: 'Drowned Crown',
    bonuses: [
      { parts: 2, trait: { text: '+20% health', health: 1.2 } },
      {
        parts: 4,
        trait: {
          text: '+20% damage, your class item pushes monsters back',
          damage: 1.2,
          wave: true,
        },
      },
    ],
  },
  talons: {
    name: 'Mother’s Talons',
    bonuses: [
      { parts: 2, trait: { text: '+20% fire rate', fireRate: 1.2 } },
      {
        parts: 4,
        trait: {
          text: `+20% damage, every ${HITS_TO_HEAL}th hit restores 5% health`,
          damage: 1.2,
          healOnHits: 0.05,
        },
      },
    ],
  },
  curse: {
    name: 'Curse of the Well',
    bonuses: [
      { parts: 2, trait: { text: '+20% damage', damage: 1.2 } },
      {
        parts: 4,
        trait: {
          text: '+20% fire rate, a kill restores 15% mana',
          fireRate: 1.2,
          manaOnKill: 0.15,
        },
      },
    ],
  },
};

/** One design of an item, which exists in a range of tiers. */
export interface Model {
  /** The IDs of its items start with it. The same as `type` when missing. Must never change. */
  id?: string;
  /** Also the name of the picture. */
  type: string;
  name: string;
  kind: ItemKind;
  /** The only class that can equip it, or null for everyone. */
  class: ClassId | null;
  rarity: Rarity;
  /** The first and the last one. Players own items, so a range may only grow. */
  tiers: readonly [number, number];
  /** See `Item`. */
  share?: number;
  /** What it adds to the stats grows with the power of the item, see `traitOf`. */
  trait?: Quirk;
  /** See `Item`. */
  special?: SpecialId;
  /** The set it is a part of. Only collector items have one. */
  set?: SetId;
}

type Design = Pick<Model, 'id' | 'share' | 'trait' | 'special'>;
/** A row of the table: type, name, tiers and what sets it apart. */
type Row = [type: string, name: string, tiers: readonly [number, number], design?: Design];

const LABELS: Record<keyof Stats, string> = {
  hp: 'health',
  mana: 'mana',
  attack: 'attack',
  defence: 'defence',
  speed: 'speed',
  dexterity: 'dexterity',
};

/** The same as `Trait` for the lowest power, without the text, which follows from the numbers. */
export interface Quirk extends Omit<Trait, 'text'> {
  /** What the numbers do not tell. */
  words?: string;
}

/** An item of power 15 adds twice as much to the stats as its row says. */
const DOUBLE_POWER = 15;

/**
 * What a stat of the table is worth on an item of this power. Speed does not grow, or players would
 * outrun everything, and neither do drawbacks.
 */
const grow = (stat: keyof Stats, value: number, power: number) =>
  stat === 'speed' || value < 0 ? value : Math.round(value * (1 + power / DOUBLE_POWER));

/** The trait of an item of this power, see `powerOf`, described by its own numbers. */
export function traitOf({ words, ...quirk }: Quirk, power: number): Trait {
  const stats: Partial<Stats> = {};
  const parts = words ? [words] : [];
  for (const name of Object.keys(quirk.stats ?? {}) as (keyof Stats)[]) {
    const value = grow(name, quirk.stats?.[name] ?? 0, power);
    stats[name] = value;
    parts.push(`${value > 0 ? '+' : ''}${value} ${LABELS[name]}`);
  }
  const { regeneration, healOnKill } = quirk;
  if (regeneration) parts.push(`you heal ${regeneration} times as fast`);
  if (healOnKill) parts.push(`a kill restores ${Math.round(healOnKill * 100)}% health`);
  const text = parts.join(', ');
  return { ...quirk, text: text.charAt(0).toUpperCase() + text.slice(1), stats };
}

const bonus = (stats: Partial<Stats>, others: Omit<Quirk, 'words' | 'stats'> = {}): Quirk => ({
  stats,
  ...others,
});

/** What a weapon does differently from the first one of its class. */
const shoots = (
  words: string,
  weapon: Partial<Weapon>,
  others: Omit<Quirk, 'words' | 'weapon'> = {},
): Quirk => ({ words, weapon, ...others });

const models = (
  classId: ClassId | null,
  kind: ItemKind,
  { basic, rare }: Record<'basic' | 'rare', Row[]>,
): Model[] =>
  (['basic', 'rare'] as const).flatMap((rarity) =>
    (rarity === 'basic' ? basic : rare).map(([type, name, tiers, design]) => ({
      type,
      name,
      kind,
      class: classId,
      rarity,
      tiers,
      ...design,
    })),
  );

/** A part of the Drowned Crown, of the best tier that monsters of the level of the Drowner King drop. */
const crown = (
  classId: ClassId | null,
  kind: ItemKind,
  type: string,
  name: string,
  hp = 30,
): Model => ({
  type: `drowned-${type}`,
  name: `Drowned King’s ${name}`,
  kind,
  class: classId,
  rarity: 'collector',
  tiers: [5, 5],
  set: 'crown',
  ...(kind === 'classItem' && { special: 'tide' }),
  trait: bonus({ hp }),
});

/** A part of the Mother’s Talons, of the best tier that monsters of the level of the Striga Mother drop. */
const talon = (
  classId: ClassId | null,
  kind: ItemKind,
  type: string,
  name: string,
  dexterity = 6,
): Model => ({
  type: `striga-${type}`,
  name: `Striga’s ${name}`,
  kind,
  class: classId,
  rarity: 'collector',
  tiers: [12, 12],
  set: 'talons',
  ...(kind === 'classItem' && { special: 'talons' }),
  trait: bonus({ dexterity }),
});

/** A part of the Curse of the Well, of the best tier that monsters of the level of the Bies of the Well drop. */
const curse = (
  classId: ClassId | null,
  kind: ItemKind,
  type: string,
  name: string,
  attack = 4,
): Model => ({
  type: `well-${type}`,
  name: `Well-Cursed ${name}`,
  kind,
  class: classId,
  rarity: 'collector',
  tiers: [15, 15],
  set: 'curse',
  ...(kind === 'classItem' && { special: 'curse' }),
  trait: bonus({ attack }),
});

export const MODELS: Model[] = [
  ...models('warrior', 'weapon', {
    basic: [
      ['sword', 'Sword', [0, 15]],
      [
        'axe',
        'Battle Axe',
        [1, 8],
        {
          trait: shoots('Slow but heavy', {
            look: Look.axe,
            motion: Motion.heave,
            damage: 45,
            rate: 1.1,
          }),
        },
      ],
      [
        'spear',
        'Boar Spear',
        [4, 11],
        {
          trait: shoots('Reaches far', {
            look: Look.quarrel,
            motion: Motion.dart,
            damage: 32,
            rate: 1.5,
            range: 5.5,
            speed: 16,
          }),
        },
      ],
      [
        'maul',
        'Maul',
        [7, 15],
        {
          trait: shoots('Slow, crushes all targets', {
            motion: Motion.settle,
            damage: 47,
            rate: 0.9,
            range: 3,
            piercing: true,
          }),
        },
      ],
      [
        'greatsword',
        'Greatsword',
        [10, 15],
        {
          trait: shoots('Cuts three times at once', {
            damage: 21,
            rate: 1.1,
            projectiles: 3,
            spread: 0.2,
          }),
        },
      ],
    ],
    rare: [
      [
        'sword',
        'Headsman’s Sword',
        [0, 6],
        { id: 'rare-sword', trait: { words: '+1 range', weapon: { range: 4.5 } } },
      ],
      [
        'storm-axe',
        'Perun’s Axe',
        [3, 9],
        {
          trait: shoots('Lightning strikes all targets and returns', {
            look: Look.axe,
            motion: Motion.boomerang,
            damage: 37,
            rate: 1.3,
            range: 5,
            speed: 18,
            piercing: true,
          }),
        },
      ],
      [
        'sabre',
        'Wolf’s Tooth',
        [6, 15],
        {
          trait: shoots('Very fast', { damage: 24, rate: 2.4 }, { healOnKill: 0.03 }),
        },
      ],
      [
        'sunblade',
        'Kladenets',
        [10, 15],
        {
          trait: shoots(
            'The blade flies far',
            { motion: Motion.straight, damage: 34, range: 6, speed: 18 },
            { stats: { defence: 8 } },
          ),
        },
      ],
    ],
  }),
  ...models('warrior', 'classItem', {
    basic: [
      ['horn', 'War Horn', [0, 15]],
      ['drum', 'War Drum', [2, 15], { trait: bonus({ dexterity: 5, defence: -2 }) }],
      ['banner', 'War Banner', [7, 15], { trait: bonus({ defence: 7, dexterity: -4 }) }],
    ],
    rare: [
      [
        'horn',
        'Horn of the Hunt',
        [0, 6],
        { id: 'rare-horn', special: 'hounds', trait: bonus({ attack: 4 }) },
      ],
      ['aurochs-horn', 'Aurochs Horn', [4, 11], { special: 'stampede', trait: bonus({ hp: 60 }) }],
      [
        'thunder-drum',
        'Thunder Drum',
        [9, 15],
        { special: 'thunder', trait: bonus({ attack: 8, dexterity: 6 }) },
      ],
    ],
  }),
  ...models('welldigger', 'weapon', {
    basic: [
      ['pickaxe', 'Pickaxe', [0, 15]],
      [
        'shovel',
        'Shovel',
        [1, 8],
        {
          trait: shoots('Light and fast', {
            motion: Motion.straight,
            damage: 26,
            rate: 1.7,
            range: 4,
          }),
        },
      ],
      [
        'sledgehammer',
        'Sledgehammer',
        [4, 11],
        {
          trait: shoots('Very slow, very heavy', { motion: Motion.heave, damage: 54, rate: 0.75 }),
        },
      ],
      [
        'anchor',
        'Anchor',
        [7, 15],
        {
          trait: shoots('Short but crushing', {
            motion: Motion.boomerang,
            damage: 50,
            rate: 0.9,
            range: 3.5,
          }),
        },
      ],
      [
        'chain-hook',
        'Well Chain',
        [10, 15],
        {
          trait: shoots('Reaches very far', {
            look: Look.spike,
            motion: Motion.boomerang,
            damage: 33,
            range: 7,
            speed: 15,
          }),
        },
      ],
    ],
    rare: [
      [
        'pickaxe',
        'Gravebreaker',
        [0, 6],
        { id: 'rare-pickaxe', trait: { words: '+1 range', weapon: { range: 5.5 } } },
      ],
      [
        'gilded-pick',
        'Skarbnik’s Pick',
        [3, 9],
        { trait: shoots('Quicker', { damage: 36, rate: 1.2 }, { stats: { defence: 5 } }) },
      ],
      [
        'bell-hammer',
        'Bell Hammer',
        [6, 15],
        {
          trait: shoots('Sends out three waves', {
            look: Look.slash,
            motion: Motion.heave,
            damage: 22,
            rate: 0.9,
            projectiles: 3,
            spread: 0.12,
            range: 5,
          }),
        },
      ],
      [
        'crystal-pick',
        'Heart of the Mountain',
        [10, 15],
        {
          trait: {
            weapon: { look: Look.icicle, motion: Motion.boomerang, rate: 1.3, range: 5.5 },
            healOnKill: 0.04,
          },
        },
      ],
    ],
  }),
  ...models('welldigger', 'classItem', {
    basic: [
      ['lantern', 'Lantern', [0, 15]],
      ['candle', 'Miner’s Candle', [2, 15], { trait: bonus({ attack: 3, defence: -2 }) }],
      ['brazier', 'Brazier', [7, 15], { trait: bonus({ hp: 80, speed: -0.1 }) }],
    ],
    rare: [
      [
        'lantern',
        'Corpse Light',
        [0, 6],
        {
          id: 'rare-lantern',
          special: 'souls',
          trait: bonus({ defence: 4 }),
        },
      ],
      [
        'wisp-lantern',
        'Wisp Lantern',
        [4, 11],
        { special: 'wisps', trait: bonus({ speed: 0.5, defence: 3 }) },
      ],
      [
        'dragon-eye',
        'Dragon’s Eye',
        [9, 15],
        { special: 'dragonfire', trait: bonus({ attack: 8, defence: 5 }) },
      ],
    ],
  }),
  ...models('archer', 'weapon', {
    basic: [
      ['bow', 'Bow', [0, 15]],
      [
        'shortbow',
        'Short Bow',
        [1, 8],
        { trait: shoots('Fast, but does not reach far', { damage: 21, rate: 2.3, range: 7 }) },
      ],
      [
        'crossbow',
        'Crossbow',
        [4, 11],
        {
          trait: shoots('Slow, with heavy and fast bolts', {
            look: Look.quarrel,
            motion: Motion.dart,
            damage: 42,
            rate: 0.9,
            speed: 24,
          }),
        },
      ],
      [
        'longbow',
        'Longbow',
        [7, 15],
        { trait: shoots('Reaches very far', { damage: 28, rate: 1.3, range: 11, speed: 20 }) },
      ],
      [
        'twin-bow',
        'Twin Bow',
        [10, 15],
        {
          trait: shoots('Fires two arrows that wind around each other', {
            motion: Motion.weave,
            damage: 16,
            rate: 1.5,
            projectiles: 2,
            spread: 0,
          }),
        },
      ],
    ],
    rare: [
      [
        'bow',
        'Gallows Bow',
        [0, 6],
        {
          id: 'rare-bow',
          trait: { words: 'Arrows pierce all targets', weapon: { piercing: true } },
        },
      ],
      [
        'firebird-bow',
        'Firebird Bow',
        [3, 9],
        {
          trait: shoots('Fires a fan of three flames', {
            look: Look.fireball,
            motion: Motion.straight,
            damage: 15,
            rate: 1.4,
            projectiles: 3,
            spread: 0.12,
          }),
        },
      ],
      [
        'basilisk-crossbow',
        'Basilisk Crossbow',
        [6, 15],
        {
          trait: shoots('Heavy bolts pierce all targets', {
            look: Look.quarrel,
            motion: Motion.dart,
            damage: 39,
            rate: 1,
            speed: 24,
            range: 10,
            piercing: true,
          }),
        },
      ],
      [
        'moon-bow',
        'Moonstring',
        [10, 15],
        {
          trait: shoots('Very fast', {
            look: Look.star,
            motion: Motion.dart,
            damage: 20,
            rate: 2.4,
            speed: 22,
          }),
        },
      ],
    ],
  }),
  ...models('archer', 'classItem', {
    basic: [
      ['quiver', 'Quiver', [0, 15]],
      ['bolt-case', 'Bolt Case', [2, 15], { trait: bonus({ attack: 3, speed: -0.1 }) }],
      ['feather-quiver', 'Feathered Quiver', [7, 15], { trait: bonus({ speed: 0.3, hp: -20 }) }],
    ],
    rare: [
      [
        'quiver',
        'Raven Quiver',
        [0, 6],
        {
          id: 'rare-quiver',
          special: 'ravens',
          trait: bonus({ dexterity: 8 }),
        },
      ],
      ['trophy', 'Hunter’s Trophy', [4, 11], { special: 'jaws', trait: bonus({ attack: 6 }) }],
      [
        'star-quiver',
        'Quiver of Stars',
        [9, 15],
        { special: 'stars', trait: bonus({ dexterity: 12, attack: 5 }) },
      ],
    ],
  }),
  ...models('shade', 'weapon', {
    basic: [
      ['daggers', 'Daggers', [0, 15]],
      [
        'sickle',
        'Sickle',
        [1, 8],
        {
          trait: shoots('Slower, with deep cuts, and returns', {
            look: Look.slash,
            motion: Motion.boomerang,
            damage: 27,
            rate: 1.7,
            range: 4.5,
          }),
        },
      ],
      [
        'throwing-knives',
        'Throwing Knives',
        [4, 11],
        {
          trait: shoots('Reach far', {
            motion: Motion.straight,
            damage: 19,
            range: 7.5,
            speed: 18,
          }),
        },
      ],
      [
        'claws',
        'Iron Claws',
        [7, 15],
        {
          trait: shoots('Extremely fast', {
            look: Look.spike,
            motion: Motion.dart,
            damage: 17,
            rate: 3.2,
            range: 5,
          }),
        },
      ],
      [
        'throwing-stars',
        'Throwing Stars',
        [10, 15],
        {
          trait: shoots('Three at a time', {
            look: Look.star,
            motion: Motion.heave,
            damage: 13,
            rate: 1.8,
            projectiles: 3,
            spread: 0.12,
            range: 6,
          }),
        },
      ],
    ],
    rare: [
      ['daggers', 'Mora’s Claws', [0, 6], { id: 'rare-daggers', trait: bonus({ dexterity: 10 }) }],
      [
        'viper-fangs',
        'Viper Fangs',
        [3, 9],
        {
          trait: shoots('Always strike in pairs', {
            look: Look.spike,
            motion: Motion.weave,
            damage: 15,
            rate: 2,
            projectiles: 2,
            spread: 0,
          }),
        },
      ],
      [
        'reaper-sickle',
        'Death’s Sickle',
        [6, 15],
        {
          trait: shoots(
            'Reaps all targets',
            { look: Look.slash, motion: Motion.boomerang, damage: 25, rate: 1.7, piercing: true },
            { healOnKill: 0.03 },
          ),
        },
      ],
      [
        'noon-midnight',
        'Noon and Midnight',
        [10, 15],
        {
          trait: shoots('Two daggers that pierce all targets', {
            motion: Motion.weave,
            damage: 13,
            projectiles: 2,
            spread: 0,
            range: 6.5,
            piercing: true,
          }),
        },
      ],
    ],
  }),
  ...models('shade', 'classItem', {
    basic: [
      ['cloak', 'Cloak', [0, 15]],
      ['mask', 'Mask', [2, 15], { trait: bonus({ dexterity: 6, hp: -10 }) }],
      ['smoke-vial', 'Smoke Vial', [7, 15], { trait: bonus({ attack: 6, defence: -3 }) }],
    ],
    rare: [
      [
        'cloak',
        'Mist Cloak',
        [0, 6],
        { id: 'rare-cloak', special: 'mist', trait: bonus({ speed: 0.5 }) },
      ],
      ['likho-mask', 'Likho’s Mask', [4, 11], { special: 'likho', trait: bonus({ attack: 6 }) }],
      [
        'raven-mantle',
        'Raven Mantle',
        [9, 15],
        { special: 'flock', trait: bonus({ speed: 0.5, dexterity: 8 }) },
      ],
    ],
  }),
  ...models('mage', 'weapon', {
    basic: [
      ['staff', 'Staff', [0, 15]],
      [
        'rod',
        'Rod',
        [1, 8],
        {
          trait: shoots('One strong bolt that reaches far', {
            motion: Motion.straight,
            damage: 23,
            projectiles: 1,
            range: 9,
          }),
        },
      ],
      [
        'skull-staff',
        'Skull Staff',
        [4, 11],
        {
          trait: shoots('A slow raven flies through all targets', {
            look: Look.raven,
            motion: Motion.weave,
            damage: 41,
            rate: 0.9,
            projectiles: 1,
            speed: 9,
            piercing: true,
          }),
        },
      ],
      [
        'frost-staff',
        'Frost Staff',
        [7, 15],
        {
          trait: shoots('A fan of five shards', {
            look: Look.icicle,
            motion: Motion.settle,
            damage: 12,
            rate: 1.1,
            projectiles: 5,
            spread: 0.09,
            range: 6,
          }),
        },
      ],
      [
        'orb',
        'Orb',
        [10, 15],
        {
          trait: shoots('A fast stream of bolts', {
            motion: Motion.dart,
            damage: 16,
            rate: 2.6,
            projectiles: 1,
          }),
        },
      ],
    ],
    rare: [
      [
        'staff',
        'Three-Eyed Staff',
        [0, 6],
        {
          id: 'rare-staff',
          trait: {
            words: 'Fires a third bolt',
            // Just wide enough to tell them apart, so that all three can hit one target.
            weapon: { projectiles: 3, spread: 0.025, damage: 11 },
          },
        },
      ],
      [
        'ember-staff',
        'Ember Staff',
        [3, 9],
        {
          trait: shoots('Two heavy fireballs', {
            look: Look.fireball,
            motion: Motion.heave,
            damage: 22,
            rate: 1.2,
            speed: 12,
            spread: 0.1,
          }),
        },
      ],
      [
        'needle',
        'Koshchei’s Needle',
        [6, 15],
        {
          trait: shoots('Flies very far through all targets', {
            look: Look.spike,
            motion: Motion.dart,
            damage: 24,
            rate: 1.5,
            projectiles: 1,
            range: 11,
            speed: 22,
            piercing: true,
          }),
        },
      ],
      [
        'storm-staff',
        'Eye of the Storm',
        [10, 15],
        {
          trait: shoots('Fires four bolts', {
            motion: Motion.weave,
            damage: 11,
            rate: 1.4,
            projectiles: 4,
            spread: 0.03,
          }),
        },
      ],
    ],
  }),
  ...models('mage', 'classItem', {
    basic: [
      ['tome', 'Tome', [0, 15]],
      ['scroll', 'Scroll', [2, 15], { trait: bonus({ dexterity: 6, defence: -1 }) }],
      ['rune-stone', 'Rune Stone', [7, 15], { trait: bonus({ defence: 6, speed: -0.1 }) }],
    ],
    rare: [
      [
        'tome',
        'Black Tome',
        [0, 6],
        { id: 'rare-tome', special: 'hands', trait: bonus({ attack: 5 }) },
      ],
      ['eye-jar', 'Eye in a Jar', [4, 11], { special: 'gaze', trait: bonus({ dexterity: 9 }) }],
      [
        'dead-book',
        'Book of the Dead',
        [9, 15],
        { special: 'skulls', trait: bonus({ attack: 9 }, { healOnKill: 0.03 }) },
      ],
    ],
  }),
  ...models('herbalist', 'weapon', {
    basic: [
      ['wand', 'Wand', [0, 15]],
      [
        'birch-branch',
        'Birch Branch',
        [1, 8],
        { trait: shoots('Fast, but does not reach far', { damage: 22, rate: 2.2, range: 6.5 }) },
      ],
      [
        'thorn-rod',
        'Thorn Rod',
        [4, 11],
        {
          trait: shoots('Fires three thorns', {
            look: Look.spike,
            motion: Motion.straight,
            damage: 17,
            rate: 1.3,
            projectiles: 3,
            spread: 0.08,
          }),
        },
      ],
      [
        'antler-wand',
        'Antler Wand',
        [7, 15],
        {
          trait: shoots('Reaches far', {
            motion: Motion.dart,
            damage: 30,
            rate: 1.3,
            range: 10,
            speed: 18,
          }),
        },
      ],
      [
        'mushroom-staff',
        'Toadstool Staff',
        [10, 15],
        {
          trait: shoots('Slow spores go through all targets', {
            look: Look.star,
            motion: Motion.settle,
            damage: 41,
            rate: 0.9,
            speed: 12,
            piercing: true,
          }),
        },
      ],
    ],
    rare: [
      [
        'wand',
        'Fern Flower Wand',
        [0, 6],
        {
          id: 'rare-wand',
          trait: { words: 'Leaves pierce all targets', weapon: { piercing: true } },
        },
      ],
      [
        'honey-wand',
        'Beekeeper’s Wand',
        [3, 9],
        {
          trait: shoots(
            'Sends two bees',
            { look: Look.star, motion: Motion.weave, damage: 19, projectiles: 2, spread: 0 },
            { regeneration: 2.5 },
          ),
        },
      ],
      [
        'mandrake',
        'Mandrake',
        [6, 15],
        {
          trait: { weapon: { motion: Motion.boomerang, damage: 28, rate: 1.7 }, healOnKill: 0.04 },
        },
      ],
      [
        'world-branch',
        'Branch of the World Tree',
        [10, 15],
        {
          trait: shoots(
            'Three leaves',
            { motion: Motion.weave, damage: 16, rate: 1.3, projectiles: 3, spread: 0.05, range: 9 },
            { stats: { hp: 60 } },
          ),
        },
      ],
    ],
  }),
  ...models('herbalist', 'classItem', {
    basic: [
      ['censer', 'Censer', [0, 15]],
      ['herb-pouch', 'Herb Pouch', [2, 15], { trait: bonus({ attack: 3, hp: -10 }) }],
      ['healing-bell', 'Healing Bell', [7, 15], { trait: bonus({ defence: 6, dexterity: -4 }) }],
    ],
    rare: [
      [
        'censer',
        'Widow’s Censer',
        [0, 6],
        { id: 'rare-censer', special: 'poison', trait: bonus({ hp: 30 }) },
      ],
      [
        'kupala-wreath',
        'Kupala Wreath',
        [4, 11],
        { special: 'dance', trait: bonus({ dexterity: 6, speed: 0.3 }) },
      ],
      [
        'living-water',
        'Living Water',
        [9, 15],
        { special: 'spring', trait: bonus({ hp: 80 }, { regeneration: 2.5 }) },
      ],
    ],
  }),
  ...models(null, 'armour', {
    basic: [
      ['armour', 'Armour', [0, 15]],
      ['jerkin', 'Leather Jerkin', [1, 7], { share: 0.7, trait: bonus({ speed: 0.2 }) }],
      ['robe', 'Robe', [1, 9], { share: 0.6, trait: bonus({ attack: 4 }) }],
      ['chainmail', 'Chainmail', [3, 10], { share: 0.9, trait: bonus({ hp: 25 }) }],
      ['fur-coat', 'Fur Coat', [5, 12], { share: 0.75, trait: bonus({ hp: 60 }) }],
      ['scale-armour', 'Scale Armour', [7, 15], { share: 0.85, trait: bonus({ attack: 5 }) }],
      ['plate-armour', 'Plate Armour', [8, 15], { share: 1.35, trait: bonus({ speed: -0.3 }) }],
      [
        'shadow-garb',
        'Shadow Garb',
        [10, 15],
        { share: 0.7, trait: bonus({ dexterity: 10, speed: 0.2 }) },
      ],
    ],
    rare: [
      [
        'armour',
        'Drowned Mail',
        [0, 6],
        { id: 'rare-armour', trait: bonus({}, { regeneration: 3 }) },
      ],
      ['bear-hide', 'Bear Hide', [3, 9], { share: 0.9, trait: bonus({ hp: 50, attack: 3 }) }],
      ['zmey-scales', 'Zmey Scales', [6, 15], { trait: bonus({ attack: 7 }) }],
      [
        'star-robe',
        'Robe of Stars',
        [8, 15],
        { share: 0.7, trait: bonus({ attack: 10, dexterity: 6 }) },
      ],
      [
        'widow-veil',
        'Widow’s Veil',
        [10, 15],
        { share: 0.8, trait: bonus({ speed: 0.5 }, { healOnKill: 0.04 }) },
      ],
      [
        'koshchei-plate',
        'Koshchei’s Plate',
        [10, 15],
        { share: 1.25, trait: bonus({ speed: -0.2 }, { regeneration: 4 }) },
      ],
    ],
  }),
  ...models(null, 'ring', {
    basic: [
      ['ring', 'Ring', [0, 15]],
      ['iron-band', 'Iron Band', [1, 7], { share: 0.8, trait: bonus({ defence: 3 }) }],
      ['garnet-ring', 'Garnet Ring', [1, 8], { share: 0.6, trait: bonus({ attack: 4 }) }],
      ['emerald-ring', 'Emerald Ring', [3, 10], { share: 0.6, trait: bonus({ dexterity: 7 }) }],
      [
        'amber-ring',
        'Amber Ring',
        [4, 11],
        { share: 0.8, trait: bonus({}, { regeneration: 1.5 }) },
      ],
      ['bone-ring', 'Bone Ring', [6, 15], { share: 0.8, trait: bonus({}, { healOnKill: 0.01 }) }],
      ['sapphire-ring', 'Sapphire Ring', [8, 15], { share: 0.6, trait: bonus({ speed: 0.3 }) }],
      ['signet-ring', 'Signet Ring', [9, 15], { share: 0.6, trait: bonus({ attack: 8 }) }],
    ],
    rare: [
      [
        'ring',
        'Gravedigger’s Ring',
        [0, 6],
        { id: 'rare-ring', trait: bonus({}, { healOnKill: 0.05 }) },
      ],
      ['serpent-ring', 'Serpent Ring', [2, 9], { share: 0.8, trait: bonus({ dexterity: 10 }) }],
      [
        'pearl-ring',
        'Drowner’s Pearl',
        [4, 11],
        { trait: bonus({ defence: 4 }, { regeneration: 2.5 }) },
      ],
      ['wolf-ring', 'Wolf Ring', [6, 13], { share: 0.6, trait: bonus({ attack: 7, speed: 0.3 }) }],
      [
        'likho-eye',
        'Eye of Likho',
        [8, 15],
        { share: 0.35, trait: bonus({ attack: 12, dexterity: 8 }) },
      ],
      ['frozen-tear', 'Frozen Tear', [9, 15], { share: 0.9, trait: bonus({ defence: 9 }) }],
      [
        'koshchei-ring',
        'Ring of Koshchei',
        [11, 15],
        { share: 0.8, trait: bonus({ attack: 5 }, { healOnKill: 0.06 }) },
      ],
    ],
  }),
  crown('warrior', 'weapon', 'sword', 'Sword'),
  crown('warrior', 'classItem', 'horn', 'Horn'),
  crown('welldigger', 'weapon', 'pickaxe', 'Pickaxe'),
  crown('welldigger', 'classItem', 'lantern', 'Lantern'),
  crown('archer', 'weapon', 'bow', 'Bow'),
  crown('archer', 'classItem', 'quiver', 'Quiver'),
  crown('shade', 'weapon', 'daggers', 'Daggers'),
  crown('shade', 'classItem', 'cloak', 'Cloak'),
  crown('mage', 'weapon', 'staff', 'Staff'),
  crown('mage', 'classItem', 'tome', 'Tome'),
  crown('herbalist', 'weapon', 'wand', 'Wand'),
  crown('herbalist', 'classItem', 'censer', 'Censer'),
  crown(null, 'armour', 'armour', 'Mail', 60),
  crown(null, 'ring', 'ring', 'Signet', 40),
  talon('warrior', 'weapon', 'sword', 'Sword'),
  talon('warrior', 'classItem', 'horn', 'Horn'),
  talon('welldigger', 'weapon', 'pickaxe', 'Pickaxe'),
  talon('welldigger', 'classItem', 'lantern', 'Lantern'),
  talon('archer', 'weapon', 'bow', 'Bow'),
  talon('archer', 'classItem', 'quiver', 'Quiver'),
  talon('shade', 'weapon', 'daggers', 'Daggers'),
  talon('shade', 'classItem', 'cloak', 'Cloak'),
  talon('mage', 'weapon', 'staff', 'Staff'),
  talon('mage', 'classItem', 'tome', 'Tome'),
  talon('herbalist', 'weapon', 'wand', 'Wand'),
  talon('herbalist', 'classItem', 'censer', 'Censer'),
  talon(null, 'armour', 'armour', 'Hide', 12),
  talon(null, 'ring', 'ring', 'Claw Ring', 8),
  curse('warrior', 'weapon', 'sword', 'Sword'),
  curse('warrior', 'classItem', 'horn', 'Horn'),
  curse('welldigger', 'weapon', 'pickaxe', 'Pickaxe'),
  curse('welldigger', 'classItem', 'lantern', 'Lantern'),
  curse('archer', 'weapon', 'bow', 'Bow'),
  curse('archer', 'classItem', 'quiver', 'Quiver'),
  curse('shade', 'weapon', 'daggers', 'Daggers'),
  curse('shade', 'classItem', 'cloak', 'Cloak'),
  curse('mage', 'weapon', 'staff', 'Staff'),
  curse('mage', 'classItem', 'tome', 'Tome'),
  curse('herbalist', 'weapon', 'wand', 'Wand'),
  curse('herbalist', 'classItem', 'censer', 'Censer'),
  curse(null, 'armour', 'armour', 'Mail', 8),
  curse(null, 'ring', 'ring', 'Signet', 6),
];
