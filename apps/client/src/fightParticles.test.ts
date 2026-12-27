import type { Carriable, Vector } from '@damn/shared';
import { expect, test } from 'vitest';
import type { Bag } from './bags.js';
import type { Burst } from './burst.js';
import { BURSTS } from './bursts.js';
import { createFightParticles, type Body } from './fightParticles.js';

const BODY: Body = { at: { x: 5, y: 5 }, height: 0.5, size: 1, colours: ['#526a3c'] };
const HERE = { x: 4, y: 5 };

function setup() {
  const thrown: Burst[] = [];
  const triples: Vector[] = [];
  const fight = createFightParticles(
    {
      burst(at, burst) {
        thrown.push(burst);
        if (burst === BURSTS.triple) triples.push(at);
      },
    },
    () => {},
  );
  /** Everything thrown since the last call. */
  const news = () => thrown.splice(0);
  return { fight, news, triples };
}
const bag = (rarity: Bag['rarity'], id: number): Bag => ({
  at: { x: 5, y: 5 },
  items: [{ id, item: {} as Carriable }],
  rarity,
});

test('quick hits do not cover a monster with chips', () => {
  const { fight, news } = setup();
  for (let i = 0; i < 60; i++) {
    fight.hit(1, BODY, 0);
    fight.update(1 / 60, HERE);
  }
  const count = news().length;
  expect(count).toBeGreaterThan(5);
  expect(count).toBeLessThanOrEqual(12);
});

test('only a kill that gives XP sends something to the player', () => {
  const { fight, news } = setup();
  fight.death(1, BODY);
  fight.update(0.02, HERE);
  expect(news()).toEqual([BURSTS.death, BURSTS.dust]);
  fight.death(2, BODY, () => HERE);
  fight.update(0.02, HERE);
  expect(news()).toEqual([BURSTS.death, BURSTS.dust, BURSTS.xp]);
});

test('three monsters killed by one blow of the player burst together, in the middle', () => {
  const { fight, triples } = setup();
  const kill = (x: number, heir?: () => Vector) =>
    fight.death(x, { ...BODY, at: { x, y: 5 } }, heir);
  // One after another is not one blow, however quick.
  for (const x of [1, 2, 3]) {
    kill(x, () => HERE);
    fight.update(0.02, HERE);
  }
  // Those of others do not count.
  for (const x of [4, 5]) kill(x, () => HERE);
  kill(6);
  fight.update(0.02, HERE);
  expect(triples).toEqual([]);
  for (const x of [3, 4, 8]) kill(x, () => HERE);
  fight.update(0.02, HERE);
  expect(triples).toEqual([{ x: 5, y: 5 }]);
});

test('a boss dies in several blows, and none of them follows the player elsewhere', () => {
  const { fight, news } = setup();
  fight.death(1, { ...BODY, size: 3.5 });
  fight.update(0.02, HERE);
  expect(news()).toHaveLength(2);
  fight.update(1, HERE);
  expect(news()).toHaveLength(14);
  fight.death(2, { ...BODY, size: 3.5 });
  fight.clear();
  fight.update(2, HERE);
  expect(news()).toEqual([]);
});

test('a rare bag is announced once and glimmers until it is gone', () => {
  const { fight, news } = setup();
  fight.receive([bag('collector', 1)]);
  // It was there before the player came.
  expect(news()).toEqual([]);
  fight.receive([bag('collector', 1), bag('rare', 2), bag('basic', 3)]);
  expect(news()).toEqual([BURSTS.rare]);
  fight.update(0.4, HERE);
  expect(news()).toEqual([BURSTS.collectorGlimmer, BURSTS.rareGlimmer]);
  fight.update(0.4, { x: 90, y: 5 });
  expect(news()).toEqual([]);
  fight.receive([]);
  fight.update(0.4, HERE);
  expect(news()).toEqual([]);
});
