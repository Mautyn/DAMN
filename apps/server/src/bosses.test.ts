import { DUNGEONS, Location, MONSTERS, type ClassId, type DungeonLocation } from '@damn/shared';
import { afterEach, expect, test, vi } from 'vitest';
import { duel } from './arenaBot.js';

afterEach(() => void vi.restoreAllMocks());

/** Those with tests of their own. */
const TESTED = new Set<number>([Location.crypt, Location.nest, Location.bottom]);
const LOCATIONS = Object.keys(DUNGEONS)
  .map((id) => Number(id) as DungeonLocation)
  .filter((location) => !TESTED.has(location));
/** One who has to come close and one who does not. The simulator tries the other classes too. */
const FIGHTERS: ClassId[] = ['warrior', 'mage'];

test.each(
  LOCATIONS.flatMap((location) =>
    FIGHTERS.map((id) => [id, MONSTERS[DUNGEONS[location].boss].name, location] as const),
  ),
)(
  'a careful %s can beat %s alone',
  (id, _name, location) => {
    const seeds = [1, 2, 3, 4, 5, 6];
    const fight = seeds.map((seed) => () => duel(location, [id], seed));
    let result = { isWon: false, seconds: 0 };
    for (const run of fight) {
      result = run();
      if (result.isWon) break;
    }
    expect(result.isWon).toBe(true);
    // Neither over in a moment nor longer than the hardest boss.
    expect(result.seconds).toBeGreaterThan(30);
    expect(result.seconds).toBeLessThan(300);
  },
  60_000,
);
