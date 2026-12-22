import { expect, test, vi } from 'vitest';
import { percentile } from './numbers.js';
import { run } from './run.js';

test('the percentile is a value that this part of the values does not exceed', () => {
  const values = Array.from({ length: 100 }, (_, i) => 100 - i);
  expect(percentile(values, 0.95)).toBe(95);
  expect(percentile(values, 1)).toBe(100);
  expect(percentile([], 0.5)).toBeNaN();
});

// So that a change of the protocol, the database or the town does not break the load test unnoticed.
test('bots play against a real server', { timeout: 40_000 }, async () => {
  vi.stubEnv('DATABASE_URL', '');
  vi.stubEnv('PGHOST', '');
  vi.stubEnv('PGLITE_DIR', 'memory://');
  const result = await run({ together: true }, { outlands: 3, dungeon: 1, town: 1 }, 2);
  vi.unstubAllEnvs();

  expect(result.failures).toEqual([]);
  expect(result.places.map(({ location, players }) => [location, players]).toSorted()).toEqual([
    [0, 1],
    [1, 3],
    [3, 1],
    [4, 1],
    [5, 1],
  ]);
  expect(result.durations.length).toBeGreaterThan(20);
  expect(result.bots.snapshots).toBeGreaterThan(7 * 20);
  expect(Math.max(...result.projectiles)).toBeGreaterThan(0);
});
