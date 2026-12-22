import { CLASSES, Kind, MAX_LEVEL, ZONES, type ClassId, type MonsterKind } from '@damn/shared';
import {
  compare,
  duel,
  LEVELS,
  onPaper,
  zoneOf,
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
  /** Alone against the elite in the middle of each zone. */
  elites: (Duel & { monster: string })[];
  comparison: Comparison;
  /** At the start of each level. `usual` is the tier that the duels assume. */
  journey: (Milestone & { usual: number })[];
}

const SEED = 18;
/** One in the middle of every zone. */
const ELITE_LEVELS = ZONES.map(({ levels }) => Math.floor((levels.min + levels.max) / 2));
/** The rows of the table of the journey. */
const MILESTONES = [5, 10, 20, 30, 40, MAX_LEVEL];

const nameOf = (kind: MonsterKind) =>
  Object.entries(Kind).find(([, value]) => value === kind)?.[0] ?? String(kind);
const named = (result: Duel) => ({ ...result, monster: nameOf(result.kind) });

export const reportOn = (classId: ClassId): ClassReport => ({
  name: CLASSES.find(({ id }) => id === classId)?.name ?? classId,
  onPaper: LEVELS.map((level) => onPaper(classId, level)),
  duels: LEVELS.flatMap((level) =>
    zoneOf(level).monsters.map((kind) => named(duel(classId, kind, level))),
  ),
  elites: ELITE_LEVELS.map((level) => named(duel(classId, zoneOf(level).elite, level))),
  comparison: compare(classId),
  journey: travel(classId, SEED).map((row) => ({ ...row, usual: usualTier(row.level) })),
});

const table = (head: string[], rows: string[][]) =>
  [head, head.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const percent = (value: number) => `${Math.round(value * 100)}%`;
const hours = (seconds: number) =>
  seconds < 3600 ? `${Math.round(seconds / 60)} min` : `${(seconds / 3600).toFixed(1)} h`;

/** The whole report in Markdown. */
export function render(reports: ClassReport[], warnings: string[]) {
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
    '## Elites, alone',
    'Nothing is agreed about these, because elites are also meant for parties.',
    byClass(
      ELITE_LEVELS.map((value, i) => ({ value, i })),
      ({ value, i }) => `${reports[0]?.elites[i]?.monster ?? ''}, level ${value}`,
      ({ elites }, { i }) => {
        const row = elites[i];
        if (!row || row.won === 0) return 'lost';
        return `${row.seconds.toFixed(0)} s / ${percent(row.lost)} / won ${percent(row.won)}`;
      },
    ),
    `## The way to level ${MAX_LEVEL}`,
    'Fighting / everything, with the way between monsters, healing and coming back after death.',
    byClass(MILESTONES, level, ({ journey }, wanted) => {
      const row = journey.find((other) => other.level === wanted);
      return row ? `${hours(row.combat)} / ${hours(row.total)}` : 'never';
    }),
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
