import { MAX_LEVEL } from '@damn/shared';
import { EARLY, FIRST, type ClassReport, type PartyReport } from './report.js';

/**
 * What the game should be like, agreed in docs/GDD.md, section 6. A result outside a range is a
 * warning and not an error, because a bot is not a person.
 */

/** Before this level a player has found too few items to compare. */
const SETTLED = 10;

interface Range {
  min: number;
  max: number;
}

export const RANGES = {
  /** Seconds to kill a regular monster when nobody misses. */
  onPaper: [
    { level: 1, seconds: { min: 0.7, max: 1.3 } },
    { level: 10, seconds: { min: 1, max: 1.9 } },
    { level: 20, seconds: { min: 1.5, max: 2.7 } },
    { level: 50, seconds: { min: 1.6, max: 3.2 } },
  ],
  /** Hits of a regular monster that kill a player, on every level. Packs are the danger, not one. */
  hitsToDie: { min: 5, max: 180 },
  /** The part of the fights won against each regular monster of the own level. */
  won: { min: 0.9, max: 1 },
  /** Seconds that such a fight takes. */
  fight: { min: 0.1, max: 7 },
  /** The part of the full HP that it costs. */
  lost: { min: 0, max: 0.3 },
  /** The part of the fights won alone against an elite or a group, without potions. */
  strong: { min: 0.75, max: 1 },
  /** The same in a lair, with potions. */
  lairs: { min: 0.6, max: 1 },
  /** The same for a party against a boss. */
  party: { min: 0.75, max: 1 },
  /** The time of a class up to level `EARLY`, as a part of the mean of all classes. */
  early: { min: 0.75, max: 1.25 },
  /** Deaths of someone who plays for the first time, up to level `FIRST`. */
  beginner: { min: 0, max: 1 },
  /** Hours of everything up to the highest level, the mean of all classes. */
  total: { min: 2, max: 4.5 },
  /** How many times longer the slowest class fights than the fastest one. */
  spread: { min: 1, max: 2.6 },
  /**
   * How far the items a player finds are from the tier the other fights assume. A little behind,
   * because so far the player has fought only weaker monsters. Later rare items, which count as
   * three tiers more, put them ahead.
   */
  tierLag: { min: -1.8, max: 2.5 },
};

const isIn = (value: number, { min, max }: Range) => value >= min && value <= max;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Says what is outside the agreed ranges, one sentence each. */
export function findWarnings(reports: ClassReport[], party: PartyReport): string[] {
  const warnings: string[] = [];
  const check = (what: string, value: number, range: Range, show = (n: number) => n.toFixed(1)) => {
    if (!isIn(value, range))
      warnings.push(`${what}: ${show(value)}, expected ${show(range.min)} to ${show(range.max)}`);
  };
  /** One warning for all levels, or a weak class would fill the whole report. */
  const checkLevels = (
    what: string,
    rows: { level: number; value: number }[],
    range: Range,
    show?: (n: number) => string,
  ) => {
    const outside = rows.filter(({ value }) => !isIn(value, range));
    const distance = ({ value }: { value: number }) =>
      Math.max(range.min - value, value - range.max);
    const [worst] = outside.toSorted((a, b) => distance(b) - distance(a));
    if (!worst) return;
    const others = outside.length > 1 ? ` (and ${outside.length - 1} more)` : '';
    check(`${what} on level ${worst.level}${others}`, worst.value, range, show);
  };
  const percent = (value: number) => `${Math.round(value * 100)}%`;

  const early = mean(reports.map((report) => report.early));
  for (const report of reports) {
    const { name, onPaper, duels, journey } = report;
    for (const { level, seconds } of RANGES.onPaper) {
      const result = onPaper.find((row) => row.level === level);
      check(
        `${name}, seconds to kill on paper on level ${level}`,
        result?.secondsToKill ?? NaN,
        seconds,
      );
    }
    checkLevels(
      `${name}, hits to die`,
      onPaper.map(({ level, hitsToDie }) => ({ level, value: hitsToDie })),
      RANGES.hitsToDie,
      String,
    );
    for (const monster of new Set(duels.map((duel) => duel.monster))) {
      const what = `${name} against ${monster}`;
      const fights = duels.filter((duel) => duel.monster === monster);
      const beaten = fights.filter(({ won }) => won > 0);
      checkLevels(
        `${what}, fights won`,
        fights.map(({ level, won }) => ({ level, value: won })),
        RANGES.won,
        percent,
      );
      checkLevels(
        `${what}, seconds of a fight`,
        beaten.map(({ level, seconds }) => ({ level, value: seconds })),
        RANGES.fight,
      );
      checkLevels(
        `${what}, HP lost`,
        beaten.map(({ level, lost }) => ({ level, value: lost })),
        RANGES.lost,
        percent,
      );
    }
    for (const { monster, won } of [...report.elites, ...report.groups])
      check(`${name} alone against ${monster}, fights won`, won, RANGES.strong, percent);
    for (const { monster, won } of report.lairs)
      check(`${name} in the lairs of the ${monster}, fights won`, won, RANGES.lairs, percent);
    check(
      `${name}, time to level ${EARLY} against the mean`,
      report.early / early,
      RANGES.early,
      percent,
    );
    check(
      `${name}, deaths of a beginner up to level ${FIRST}`,
      report.beginner.deaths,
      RANGES.beginner,
      String,
    );
    for (const { level, tier, usual } of journey.filter((row) => row.level >= SETTLED))
      check(`${name}, tier of the items found up to level ${level}`, tier - usual, RANGES.tierLag);
  }

  for (const { monster, won } of party)
    check(`A party against ${monster}, fights won`, won, RANGES.party, percent);

  const ends = reports.flatMap(({ name, journey }) => {
    const end = journey.at(-1);
    if (end?.level === MAX_LEVEL) return [end];
    warnings.push(`${name} never reaches level ${MAX_LEVEL}`);
    return [];
  });
  if (ends.length === 0) return warnings;
  const combat = ends.map((end) => end.combat / 3600);
  check(`Hours to level ${MAX_LEVEL}`, mean(ends.map(({ total }) => total / 3600)), RANGES.total);
  check(
    'The slowest class against the fastest',
    Math.max(...combat) / Math.min(...combat),
    RANGES.spread,
  );
  return warnings;
}
