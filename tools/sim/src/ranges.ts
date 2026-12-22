import type { ClassReport } from './report.js';

/**
 * What the game should be like, agreed in docs/GDD.md, section 6. A result outside a range is a
 * warning and not an error, because a bot is not a person.
 */

interface Range {
  min: number;
  max: number;
}

export const RANGES = {
  /** Seconds to kill a regular monster when nobody misses. */
  onPaper: [
    { level: 1, seconds: { min: 1.6, max: 2.6 } },
    { level: 10, seconds: { min: 2.4, max: 3.9 } },
    { level: 20, seconds: { min: 4.6, max: 7.4 } },
  ],
  /** Hits of a regular monster that kill a player, on every level. */
  hitsToDie: { min: 5, max: 60 },
  /** The part of the fights won against each regular monster of the own level. */
  won: { min: 0.9, max: 1 },
  /** Seconds that such a fight takes. */
  fight: { min: 0.8, max: 12 },
  /** The part of the full HP that it costs. */
  lost: { min: 0, max: 0.5 },
  /** Hours of fighting up to level 20, the mean of all classes. */
  combat: { min: 3, max: 4 },
  /** Hours of everything up to level 20, the mean of all classes. */
  total: { min: 5, max: 7 },
  /** How many times longer the slowest class fights than the fastest one. */
  spread: { min: 1, max: 2 },
  /**
   * How far the items a player finds are from the tier the other fights assume. A little behind,
   * because so far the player has fought only weaker monsters.
   */
  tierLag: { min: -1.5, max: 1 },
};

const isIn = (value: number, { min, max }: Range) => value >= min && value <= max;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Says what is outside the agreed ranges, one sentence each. */
export function findWarnings(reports: ClassReport[]): string[] {
  const warnings: string[] = [];
  const check = (what: string, value: number, range: Range, show = (n: number) => n.toFixed(1)) => {
    if (!isIn(value, range))
      warnings.push(`${what}: ${show(value)}, expected ${show(range.min)} to ${show(range.max)}`);
  };
  const percent = (value: number) => `${Math.round(value * 100)}%`;

  for (const { name, onPaper, duels, journey } of reports) {
    for (const { level, seconds } of RANGES.onPaper) {
      const result = onPaper.find((row) => row.level === level);
      check(
        `${name}, seconds to kill on paper on level ${level}`,
        result?.secondsToKill ?? NaN,
        seconds,
      );
    }
    for (const { level, hitsToDie } of onPaper)
      check(`${name}, hits to die on level ${level}`, hitsToDie, RANGES.hitsToDie, String);
    for (const { monster, level, won, seconds, lost } of duels) {
      const what = `${name} against ${monster} on level ${level}`;
      check(`${what}, fights won`, won, RANGES.won, percent);
      if (won === 0) continue;
      check(`${what}, seconds of a fight`, seconds, RANGES.fight);
      check(`${what}, HP lost`, lost, RANGES.lost, percent);
    }
    for (const { level, tier, usual } of journey)
      check(`${name}, tier of the items found up to level ${level}`, tier - usual, RANGES.tierLag);
  }

  const ends = reports.flatMap(({ name, journey }) => {
    const end = journey.at(-1);
    if (end?.level === 20) return [end];
    warnings.push(`${name} never reaches level 20`);
    return [];
  });
  if (ends.length === 0) return warnings;
  const combat = ends.map((end) => end.combat / 3600);
  check('Hours of fighting to level 20', mean(combat), RANGES.combat);
  check('Hours to level 20', mean(ends.map(({ total }) => total / 3600)), RANGES.total);
  check(
    'The slowest class against the fastest',
    Math.max(...combat) / Math.min(...combat),
    RANGES.spread,
  );
  return warnings;
}
