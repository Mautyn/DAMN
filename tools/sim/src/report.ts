import {
  CLASSES,
  DUNGEONS,
  Kind,
  levelsIn,
  MAX_LEVEL,
  typicalLevel,
  ZONES,
  type ClassId,
  type DungeonLocation,
  type MonsterKind,
} from '@damn/shared';
import { againstBoss, againstGroup, againstLair, type Battle } from './battles.js';
import { BEGINNER } from './bot.js';
import {
  compare,
  duel,
  LEVELS,
  onPaper,
  regularsOn,
  type Comparison,
  type Duel,
  type OnPaper,
} from './duels.js';
import { usualTier } from './fight.js';
import { travel, type Milestone } from './journey.js';

/** Everything the simulator finds out about one class. */
export interface ClassReport {
  name: string;
  onPaper: OnPaper[];
  /** Against the regular monsters of every level. */
  duels: (Duel & { monster: string })[];
  /** Alone against the elite in the middle of each zone, and the mighty on its highest level. */
  elites: (Duel & { monster: string })[];
  /** Alone against the group of each zone, on the highest level of the zone. */
  groups: (Battle & { monster: string })[];
  /** Alone in the lairs of each zone, with potions. */
  lairs: (Battle & { monster: string })[];
  /** Alone against each boss, with potions. */
  bosses: (Battle & { monster: string })[];
  comparison: Comparison;
  /** At the start of each level. The tier is the mean of several journeys at first. `usual` is the tier that the duels assume. */
  journey: (Milestone & { usual: number })[];
  /** Seconds of everything up to level `EARLY`, the mean of several journeys. */
  early: number;
  /** How someone who plays for the first time gets to level `FIRST`. */
  beginner: Pick<Milestone, 'total' | 'deaths'>;
}

/** The levels up to which the start of the game is checked. */
export const EARLY = 20;
export const FIRST = 10;
/** Luck with items matters at the start, so one journey says little. */
const EARLY_SEEDS = [1, 2, 3, 4, 5];

const SEED = 18;
/** The rows of the table of the journey. */
const MILESTONES = [5, 10, 20, 30, 40, MAX_LEVEL];

const DUNGEON_LOCATIONS = Object.keys(DUNGEONS).map((id) => Number(id) as DungeonLocation);

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const nameOf = (kind: MonsterKind) =>
  Object.entries(Kind).find(([, value]) => value === kind)?.[0] ?? String(kind);
const named = (result: Duel) => ({ ...result, monster: nameOf(result.kind) });

export function reportOn(classId: ClassId): ClassReport {
  const whole = travel(classId, SEED);
  const starts = EARLY_SEEDS.map((seed) => travel(classId, seed, { until: EARLY }));
  const first = travel(classId, SEED, { until: FIRST, skill: BEGINNER });
  /** The mean of all journeys that got to this level. */
  const tierAt = (level: number) =>
    mean(
      [whole, ...starts].flatMap((rows) =>
        rows.filter((row) => row.level === level).map(({ tier }) => tier),
      ),
    );
  return {
    name: CLASSES.find(({ id }) => id === classId)?.name ?? classId,
    onPaper: LEVELS.map((level) => onPaper(classId, level)),
    duels: LEVELS.flatMap((level) =>
      regularsOn(level).map((kind) => named(duel(classId, kind, level))),
    ),
    elites: ZONES.flatMap((zone) => [
      named(duel(classId, zone.elite, typicalLevel(levelsIn(zone)))),
      ...zone.mighty.map((kind) => named(duel(classId, kind, levelsIn(zone).max))),
    ]),
    groups: ZONES.flatMap((zone) =>
      zone.group
        ? {
            ...againstGroup(classId, zone.group, levelsIn(zone).max),
            monster: nameOf(zone.group.leader),
          }
        : [],
    ),
    lairs: ZONES.map(({ name }) => ({ ...againstLair(classId, name), monster: name })),
    bosses: DUNGEON_LOCATIONS.map((location) => ({
      ...againstBoss([classId], location),
      monster: nameOf(DUNGEONS[location].boss),
    })),
    comparison: compare(classId),
    journey: whole.map((row) => ({
      ...row,
      tier: tierAt(row.level),
      usual: usualTier(row.level),
    })),
    early: mean(starts.map((rows) => rows.at(-1)?.total ?? NaN)),
    beginner: first.at(-1) ?? { total: NaN, deaths: NaN },
  };
}

const PARTY: ClassId[] = ['warrior', 'archer', 'mage', 'herbalist'];

/** A party of four against each boss. */
export const reportOnParty = () =>
  DUNGEON_LOCATIONS.map((location) => ({
    ...againstBoss(PARTY, location),
    monster: nameOf(DUNGEONS[location].boss),
  }));
export type PartyReport = ReturnType<typeof reportOnParty>;

const table = (head: string[], rows: string[][]) =>
  [head, head.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
const percent = (value: number) => `${Math.round(value * 100)}%`;
const hours = (seconds: number) =>
  seconds < 3600 ? `${Math.round(seconds / 60)} min` : `${(seconds / 3600).toFixed(1)} h`;

const show = ({ won, seconds, lost }: Omit<Battle, 'level'>) =>
  won === 0 ? 'lost' : `${seconds.toFixed(0)} s / ${percent(lost)} / won ${percent(won)}`;

/** The whole report in Markdown. */
export function render(reports: ClassReport[], party: PartyReport, warnings: string[]) {
  const names = reports.map(({ name }) => name);
  /** A table with a column for each class. */
  const byClass = <T>(
    rows: T[],
    label: (row: T) => string,
    cell: (r: ClassReport, row: T) => string,
  ) =>
    table(
      ['', ...names],
      rows.map((row) => [label(row), ...reports.map((report) => cell(report, row))]),
    );
  const level = (value: number) => `Level ${value}`;
  const battles = (key: 'elites' | 'groups' | 'lairs' | 'bosses') =>
    byClass(
      reports[0]?.[key].map((row, i) => ({ row, i })) ?? [],
      ({ row }) => `${row.monster}, level ${Math.round(row.level)}`,
      (report, { i }) => {
        const row = report[key][i];
        return row ? show(row) : '–';
      },
    );

  return [
    '# Combat balance',
    warnings.length === 0
      ? 'Everything is in the agreed ranges.'
      : `**Outside the agreed ranges:**\n\n${warnings.map((text) => `- ${text}`).join('\n')}`,
    '## On paper',
    'Seconds to kill a regular monster / its hits that kill the player. Nobody misses or dodges.',
    byClass(LEVELS, level, ({ onPaper: rows }, wanted) => {
      const row = rows.find((other) => other.level === wanted);
      return row ? `${row.secondsToKill.toFixed(1)} s / ${row.hitsToDie}` : '–';
    }),
    '## In play',
    'Seconds of a won fight / HP lost, the mean of the regular monsters of the level. The share of the fights won, if not all.',
    byClass(LEVELS, level, ({ duels }, wanted) => {
      const rows = duels.filter((row) => row.level === wanted);
      const beaten = rows.filter(({ won }) => won > 0);
      const won = mean(rows.map((row) => row.won));
      return [
        beaten.length > 0 ? `${mean(beaten.map(({ seconds }) => seconds)).toFixed(1)} s` : '–',
        percent(mean(rows.map(({ lost }) => lost))),
        ...(won < 1 ? [`won ${percent(won)}`] : []),
      ].join(' / ');
    }),
    '## Strong monsters, alone',
    'Seconds of a won fight / HP lost / fights won. Potions and healing can make the HP lost more than 100%.',
    'Elites and mighty monsters, without potions:',
    battles('elites'),
    'Groups, without potions, on the highest level of each zone:',
    battles('groups'),
    'The miniboss and the guards of a lair, with 3 potions of each kind. The level is the mean of the lairs:',
    battles('lairs'),
    '## Bosses',
    'With 3 potions of each kind. Alone, where nothing is agreed, because an average player should come with a party:',
    battles('bosses'),
    `A party of ${PARTY.length}: ${PARTY.join(', ')}.`,
    table(
      party.map(({ monster }) => monster),
      [party.map(show)],
    ),
    `## The way to level ${MAX_LEVEL}`,
    'Fighting / everything, with the way between monsters, healing and coming back after death.',
    byClass(MILESTONES, level, ({ journey }, wanted) => {
      const row = journey.find((other) => other.level === wanted);
      return row ? `${hours(row.combat)} / ${hours(row.total)}` : 'never';
    }),
    `Everything up to level ${EARLY}, the mean of ${EARLY_SEEDS.length} journeys, and up to level ${FIRST} for someone who plays for the first time:`,
    byClass(
      ['Average', 'Beginner'] as const,
      (who) => who,
      ({ early, beginner }, who) =>
        who === 'Average' ? hours(early) : `${hours(beginner.total)} / ${beginner.deaths} deaths`,
    ),
    'Monsters killed, deaths and the mean tier of the items found on the way:',
    byClass(MILESTONES, level, ({ journey }, wanted) => {
      const row = journey.find((other) => other.level === wanted);
      return row ? `${row.kills} / ${row.deaths} / ${row.tier.toFixed(1)}` : 'never';
    }),
    `## Class items and rare weapons on level ${MAX_LEVEL}`,
    byClass(
      [
        ['A fight without the class item takes', 'withoutItem'],
        ['A fight without the class item costs HP', 'lostWithoutItem'],
        ['Damage of the rare weapon to one target', 'rareWeapon'],
      ] as const,
      ([label]) => label,
      ({ comparison }, [, key]) => `× ${comparison[key].toFixed(2)}`,
    ),
  ].join('\n\n');
}
