import { Kind, MAX_LEVEL } from '@damn/shared';
import { expect, test } from 'vitest';
import { LEVELS } from './duels.js';
import { findWarnings } from './ranges.js';
import { render, type ClassReport } from './report.js';

const milestone = { level: MAX_LEVEL, combat: 6 * 3600, total: 11 * 3600, kills: 1, deaths: 0 };
const good: ClassReport = {
  name: 'Warrior',
  onPaper: LEVELS.map((level) => ({
    level,
    secondsToKill: level < 10 ? 1.5 : level < 20 ? 2.2 : level < 50 ? 4 : 6,
    hitsToDie: 10,
  })),
  duels: [{ kind: Kind.wolf, monster: 'wolf', level: 5, won: 1, seconds: 3, lost: 0.1 }],
  elites: [],
  groups: [],
  lairs: [],
  bosses: [],
  comparison: { withoutItem: 1, lostWithoutItem: 1, rareWeapon: 1 },
  journey: [{ ...milestone, tier: 6, usual: 6 }],
  early: 2400,
  beginner: { total: 480, deaths: 0 },
};
const fight = { level: 50, won: 1, seconds: 60, lost: 1 };
const party = [{ ...fight, monster: 'well-bies' }];

test('says nothing while everything is in the agreed ranges', () => {
  expect(findWarnings([good], party)).toEqual([]);
});

test('names what is outside the agreed ranges', () => {
  const [fight] = good.duels;
  const duels = fight
    ? [
        { ...fight, won: 0.5, lost: 0.8 },
        { ...fight, level: 6, won: 0.6, lost: 0.7 },
      ]
    : [];
  const warnings = findWarnings([{ ...good, duels }], party);
  expect(warnings).toEqual([
    'Warrior against wolf, fights won on level 5 (and 1 more): 50%, expected 90% to 100%',
    'Warrior against wolf, HP lost on level 5 (and 1 more): 80%, expected 0% to 50%',
  ]);
  expect(render([good], party, warnings)).toContain(warnings[0]);
});

test('notices a class that is stuck, too slow or slower than the others', () => {
  expect(findWarnings([{ ...good, journey: [] }], party)).toEqual([
    'Warrior never reaches level 50',
  ]);
  const slow = { ...milestone, combat: 19 * 3600, total: 30 * 3600, tier: 6, usual: 6 };
  const warnings = findWarnings([good, { ...good, name: 'Mage', journey: [slow] }], party);
  expect(warnings.map((text) => text.split(':')[0])).toEqual([
    'Hours to level 50',
    'The slowest class against the fastest',
  ]);
});

test('notices strong monsters that are too hard and an unfair start', () => {
  const hard = { ...fight, won: 0.2 };
  const groups = [{ ...hard, monster: 'great-bies' }];
  const lairs = [{ ...hard, monster: 'Blacklands' }];
  const beginner = { total: 480, deaths: 4 };
  const report = { ...good, groups, lairs, early: 4800, beginner };
  const warnings = findWarnings([good, report], [{ ...hard, monster: 'well-bies' }]);
  expect(warnings.map((text) => text.split(':')[0])).toEqual([
    'Warrior, time to level 20 against the mean',
    'Warrior alone against great-bies, fights won',
    'Warrior in the lairs of the Blacklands, fights won',
    'Warrior, time to level 20 against the mean',
    'Warrior, deaths of a beginner up to level 10',
    'A party against well-bies, fights won',
  ]);
  expect(render([report], party, warnings)).toContain('60 s / 100% / won 20%');
});
