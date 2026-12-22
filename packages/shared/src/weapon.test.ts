import { expect, test } from 'vitest';
import { CLASSES, type ClassId } from './character.js';
import { fireRate, monsterDefence, monsterHp, playerDamage, reduceDamage } from './formulas.js';
import { TileMap } from './map.js';
import { Flight, volley } from './projectile.js';
import { statsOf } from './stats.js';
import { WEAPONS } from './weapon.js';

/** From the table in docs/GDD.md, section 6, with a weapon of the tier usual for the level. */
const FIGHTS = [
  { level: 1, tier: 0, fastest: 1.8, slowest: 2.4 },
  { level: 10, tier: 3, fastest: 2.5, slowest: 3.5 },
  { level: 20, tier: 6, fastest: 3.5, slowest: 5.1 },
  { level: 50, tier: 15, fastest: 4.7, slowest: 7.2 },
];

/** How long a class needs to kill a regular monster of its level when it never misses. */
function secondsToKill(id: ClassId, { level, tier }: { level: number; tier: number }) {
  const { damage, rate, projectiles } = WEAPONS[id];
  const { attack, dexterity } = statsOf(id, level);
  const hit = reduceDamage(playerDamage(damage, tier, attack), monsterDefence(level));
  return monsterHp(70, level) / (hit * projectiles) / fireRate(rate, dexterity);
}

test.each(FIGHTS)('monsters of level $level die as quickly as designed', (fight) => {
  // From the highest damage to the lowest. The tank and the support come last.
  const order = ['warrior', 'mage', 'shade', 'archer', 'herbalist', 'welldigger'] as const;
  const times = order.map((id) => secondsToKill(id, fight));
  expect(times).toHaveLength(CLASSES.length);
  expect(times).toEqual(times.toSorted((a, b) => a - b));
  expect(Math.abs((times[0] ?? NaN) - fight.fastest)).toBeLessThan(0.15);
  expect(Math.abs((times.at(-1) ?? NaN) - fight.slowest)).toBeLessThan(0.15);
});

test('both bolts of the Mage hit one target even at the end of the range', () => {
  const shooter = { x: 10, y: 10 };
  const target = { x: shooter.x + WEAPONS.mage.range, y: shooter.y };
  const flights = volley(WEAPONS.mage, shooter, 0).map((s) => new Flight(new TileMap(30, 20), s));
  expect(flights.map((flight) => flight.hit(target, 0, flight.length) !== null)).toEqual([
    true,
    true,
  ]);
});

test('every class has its own projectile', () => {
  const looks = Object.values(WEAPONS).map(({ look }) => look);
  expect(new Set(looks).size).toBe(CLASSES.length);
});
