import type { MonsterKind, MonsterRank } from './monster.js';
import { Kind } from './protocol.js';
import type { ZoneName } from './zone.js';

/**
 * Daily missions, see docs/GDD.md. Every character gets one of each grade a day. To add a mission,
 * add an entry to `QUESTS`. What a grade pays is in `QUEST_REWARDS`. Nothing else needs to change.
 */

export const QUEST_GRADES = ['easy', 'medium', 'hard'] as const;
export type QuestGrade = (typeof QUEST_GRADES)[number];

export interface Reward {
  /** The part of the XP needed for the next level. */
  xp: number;
  healthPotions: number;
  manaPotions: number;
  /** On level 0, see `coinsAt`. */
  coins: number;
}

/** Starting values, not agreed yet. */
export const QUEST_REWARDS: Record<QuestGrade, Reward> = {
  easy: { xp: 0.1, healthPotions: 1, manaPotions: 0, coins: 20 },
  medium: { xp: 0.15, healthPotions: 1, manaPotions: 1, coins: 40 },
  hard: { xp: 0.25, healthPotions: 2, manaPotions: 2, coins: 80 },
};

/** Which monsters count. Every condition given has to be met. */
export interface QuestGoal {
  kinds?: readonly MonsterKind[];
  ranks?: readonly MonsterRank[];
  /** Also in the dungeons that belong to it. */
  zone?: ZoneName;
}

export interface Quest {
  /** Stored in the database and sent to the client. Only ASCII, and never reused for another one. */
  id: string;
  grade: QuestGrade;
  /** The levels of the characters who can get it. */
  levels: { min: number; max: number };
  name: string;
  /** What to do, after the number, such as "drowners". */
  target: string;
  amount: number;
  goal: QuestGoal;
}

const quest = (
  id: string,
  grade: QuestGrade,
  [min, max]: [min: number, max: number],
  name: string,
  amount: number,
  target: string,
  goal: QuestGoal,
): Quest => ({ id, grade, levels: { min, max }, name, target, amount, goal });

const MEADOWS: [number, number] = [1, 6];
const DEEPWOOD: [number, number] = [5, 15];
const MIRE: [number, number] = [13, 26];
const CINDERLANDS: [number, number] = [24, 38];
const BLACKLANDS: [number, number] = [35, 50];

/** Every level has at least two of each grade to pick from, which a test guards. */
export const QUESTS: readonly Quest[] = [
  quest('drowners', 'easy', MEADOWS, 'Dry them out', 10, 'drowners', { kinds: [Kind.drowner] }),
  quest('ghouls', 'easy', MEADOWS, 'Back in the ground', 10, 'ghouls', { kinds: [Kind.ghoul] }),
  quest('ravens', 'easy', MEADOWS, 'Too many omens', 10, 'ravens', { kinds: [Kind.raven] }),
  quest('meadows', 'medium', MEADOWS, 'Mow the Meadows', 30, 'monsters in the Meadows', {
    zone: 'Meadows',
  }),
  quest('great-ghouls', 'medium', MEADOWS, 'Break up the feast', 2, 'great ghouls', {
    kinds: [Kind['great-ghoul']],
  }),
  quest('scarecrows', 'hard', MEADOWS, 'Straw men', 3, 'scarecrows', {
    kinds: [Kind.scarecrow],
  }),
  quest('meadows-cull', 'hard', MEADOWS, 'Quiet Meadows', 60, 'monsters in the Meadows', {
    zone: 'Meadows',
  }),

  quest('wolves', 'easy', DEEPWOOD, 'Bad dogs', 12, 'wolves', { kinds: [Kind.wolf] }),
  quest('toadstools', 'easy', DEEPWOOD, 'Do not eat these', 12, 'toadstools', {
    kinds: [Kind.toadstool],
  }),
  quest('leshies', 'easy', DEEPWOOD, 'Firewood', 12, 'leshies', { kinds: [Kind.leshy] }),
  quest('deepwood', 'medium', DEEPWOOD, 'A walk in the woods', 40, 'monsters in the Deepwood', {
    zone: 'Deepwood',
  }),
  quest('great-wolves', 'medium', DEEPWOOD, 'Leaders of the pack', 3, 'great wolves', {
    kinds: [Kind['great-wolf']],
  }),
  quest('borovoys', 'hard', DEEPWOOD, 'Fell the foresters', 4, 'borovoys', {
    kinds: [Kind.borovoy],
  }),
  quest('deepwood-cull', 'hard', DEEPWOOD, 'Silent woods', 80, 'monsters in the Deepwood', {
    zone: 'Deepwood',
  }),

  quest('kikimoras', 'easy', MIRE, 'Unwelcome housekeepers', 12, 'kikimoras', {
    kinds: [Kind.kikimora],
  }),
  quest('wisps', 'easy', MIRE, 'Lights out', 12, 'wisps', { kinds: [Kind.wisp] }),
  quest('toads', 'easy', MIRE, 'Nobody kissed them', 12, 'toads', { kinds: [Kind.toad] }),
  quest('mire', 'medium', MIRE, 'Drain the swamp', 40, 'monsters in the Mire', { zone: 'Mire' }),
  quest('great-toads', 'medium', MIRE, 'Big frogs, small pond', 3, 'great toads', {
    kinds: [Kind['great-toad']],
  }),
  quest('vodyanoys', 'hard', MIRE, 'Rent is due', 4, 'vodyanoys', { kinds: [Kind.vodyanoy] }),
  quest('drowner-king', 'hard', MIRE, 'Bring down the crown', 1, 'Drowner King', {
    kinds: [Kind['drowner-king']],
  }),

  quest('strigas', 'easy', CINDERLANDS, 'Let them sleep', 12, 'strigas', { kinds: [Kind.striga] }),
  quest('noon-witches', 'easy', CINDERLANDS, 'After noon', 12, 'noon witches', {
    kinds: [Kind['noon-witch']],
  }),
  quest('ember-skulls', 'easy', CINDERLANDS, 'Mind the ashes', 12, 'ember skulls', {
    kinds: [Kind['ember-skull']],
  }),
  quest('cinderlands', 'medium', CINDERLANDS, 'Put it out', 40, 'monsters in the Cinderlands', {
    zone: 'Cinderlands',
  }),
  quest('great-ember-skulls', 'medium', CINDERLANDS, 'Hot heads', 3, 'great ember skulls', {
    kinds: [Kind['great-ember-skull']],
  }),
  quest('zmeys', 'hard', CINDERLANDS, 'Dragon season', 4, 'zmeys', { kinds: [Kind.zmey] }),
  quest('cinderlands-cull', 'hard', CINDERLANDS, 'Cold ashes', 80, 'monsters in the Cinderlands', {
    zone: 'Cinderlands',
  }),

  quest('great-bieses', 'easy', BLACKLANDS, 'Give the devil his due', 8, 'great bieses', {
    kinds: [Kind['great-bies']],
  }),
  quest('great-moras', 'easy', BLACKLANDS, 'Sleep well', 8, 'great moras', {
    kinds: [Kind['great-mora']],
  }),
  quest('great-likhos', 'easy', BLACKLANDS, 'An eye for an eye', 8, 'great likhos', {
    kinds: [Kind['great-likho']],
  }),
  quest('blacklands', 'medium', BLACKLANDS, 'Black work', 25, 'monsters in the Blacklands', {
    zone: 'Blacklands',
  }),
  quest('blacklands-elites', 'medium', BLACKLANDS, 'Not so deathless', 2, 'Koshcheis', {
    kinds: [Kind.koshchei],
  }),
  quest('blacklands-cull', 'hard', BLACKLANDS, 'Blacker work', 50, 'monsters in the Blacklands', {
    zone: 'Blacklands',
  }),
  quest('bosses', 'hard', BLACKLANDS, 'Well, damn', 1, 'boss of any dungeon', { ranks: ['boss'] }),
];

const BY_ID = new Map(QUESTS.map((entry) => [entry.id, entry]));
export const questOf = (id: string) => BY_ID.get(id);

/** One mission of a character. */
export interface QuestState {
  id: string;
  /** How many monsters so far, up to the amount. */
  count: number;
  /** Whether the reward has been collected. */
  claimed: boolean;
}

/** The missions of one day. Every change makes a new object, so it is easy to notice. */
export interface DailyQuests {
  /** Such as `2026-12-23`, or empty before the first ones. */
  day: string;
  list: readonly QuestState[];
}

/** The day in UTC, when everyone gets new missions at the same moment. */
export const questDay = (now: Date) => now.toISOString().slice(0, 10);

const DAY_MS = 24 * 60 * 60 * 1000;
/** Milliseconds until the next missions. */
export const untilNextQuests = (now: Date) => DAY_MS - (now.getTime() % DAY_MS);

/** A number that looks random but is the same everywhere for the same text (FNV-1a). */
function hashOf(text: string) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++)
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d) >>> 0;
}

/**
 * The missions of a character of this level on this day, one of each grade. Characters of a similar
 * level get the same ones, so a party can do them together.
 */
export function questsFor(day: string, level: number): DailyQuests {
  const list = QUEST_GRADES.flatMap((grade) => {
    const fitting = QUESTS.filter(
      (entry) => entry.grade === grade && entry.levels.min <= level && level <= entry.levels.max,
    );
    // The highest number wins, so a level that fits one mission more rarely changes the choice.
    const [chosen] = fitting.toSorted((a, b) => hashOf(day + b.id) - hashOf(day + a.id));
    return chosen ? [{ id: chosen.id, count: 0, claimed: false }] : [];
  });
  return { day, list };
}

export interface Kill {
  kind: MonsterKind;
  rank: MonsterRank;
  zone: ZoneName;
}

const counts = ({ kinds, ranks, zone }: QuestGoal, kill: Kill) =>
  (!kinds || kinds.includes(kill.kind)) &&
  (!ranks || ranks.includes(kill.rank)) &&
  (!zone || zone === kill.zone);

/** The missions after a kill: the same object when it does not count for any. */
export function countKill(quests: DailyQuests, kill: Kill): DailyQuests {
  let changed = false;
  const list = quests.list.map((state) => {
    const found = questOf(state.id);
    if (!found || state.count >= found.amount || !counts(found.goal, kill)) return state;
    changed = true;
    return { ...state, count: state.count + 1 };
  });
  return changed ? { ...quests, list } : quests;
}

export const isQuestDone = ({ id, count }: QuestState) =>
  count >= (questOf(id)?.amount ?? Infinity);
