import { MAX_LUCK, type Losses } from './death.js';
import type { Progress } from './character.js';
import type { MonsterKind, MonsterRank } from './monster.js';
import type { Vector } from './movement.js';

/**
 * The monster that killed a player waits for revenge in the Outlands with a name and a crown, see
 * docs/GDD.md.
 */

/** The grudge of one character. The position is where the monster lives in the Outlands. */
export interface Nemesis extends Vector {
  name: string;
  kind: MonsterKind;
  level: number;
  /** How many times in a row it has killed the character. */
  kills: number;
  /** What those deaths have cost, which revenge gives back. */
  stake: Losses;
}

/** A nemesis near the player, perhaps that of someone else. */
export interface CrownedState {
  /** Of the monster. */
  id: number;
  name: string;
  isOwn: boolean;
}

/** More kills than this do not make it any stronger. */
export const MAX_NEMESIS_KILLS = 5;

const extraKills = (kills: number) => Math.min(MAX_NEMESIS_KILLS, kills) - 1;
/** How many times the HP of its kind it has. Those that are tough already need less. */
export const nemesisHp = (kills: number, rank: MonsterRank) =>
  (rank === 'elite' || rank === 'leader' ? 2 : 4) * (1 + 0.15 * extraKills(kills));
/** How many times the damage of its kind it deals. */
export const nemesisDamage = (kills: number) => 1.3 + 0.1 * extraKills(kills);

/** Bosses and minibosses have places of their own, where the player can find them anyway. */
export const canBeNemesis = (rank: MonsterRank) => rank !== 'boss' && rank !== 'miniboss';

/** Only ASCII, because names travel like those of characters. */
const NAMES = [
  'Barnim',
  'Bogdal',
  'Chwost',
  'Dragosh',
  'Drogomir',
  'Gniewko',
  'Gorzyn',
  'Jarogniew',
  'Kosma',
  'Krzywosad',
  'Lutomir',
  'Milogost',
  'Mszczuj',
  'Niemir',
  'Ognik',
  'Przybor',
  'Radogost',
  'Siemko',
  'Skarbek',
  'Smolan',
  'Strachota',
  'Trzebor',
  'Wilczan',
  'Zlobor',
];
const EPITHETS = [
  'Bloody',
  'Bonebreaker',
  'Cruel',
  'Gloating',
  'Grim',
  'Hungry',
  'Merciless',
  'Proud',
  'Smiling',
  'Spiteful',
  'Unburied',
  'Widowmaker',
];

export function rollNemesisName(random: () => number = Math.random) {
  const pick = (list: string[]) => list[Math.floor(random() * list.length)] ?? '';
  return `${pick(NAMES)} the ${pick(EPITHETS)}`;
}

/**
 * The nemesis after a death. The same one remembers every kill, and another one takes its place
 * together with the chance to get back what the earlier deaths have cost.
 */
export function crownKiller(
  before: Nemesis | null,
  killer: Pick<Nemesis, 'kind' | 'level' | 'x' | 'y'>,
  /** Whether the killer was the nemesis already. */
  isSame: boolean,
  { points, luck }: Losses,
  random?: () => number,
): Nemesis {
  if (before && isSame) {
    const { kills, stake } = before;
    const total = { points: stake.points + points, luck: stake.luck + luck };
    return { ...before, kills: kills + 1, stake: total };
  }
  const { kind, level, x, y } = killer;
  return { name: rollNemesisName(random), kind, level, x, y, kills: 1, stake: { points, luck } };
}

/** Gives back what the nemesis took, and forgets it. */
export function takeRevenge(progress: Progress) {
  const { nemesis } = progress;
  if (!nemesis) return;
  progress.points += nemesis.stake.points;
  progress.luck = Math.min(MAX_LUCK, progress.luck + nemesis.stake.luck);
  progress.nemesis = null;
}
