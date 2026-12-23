import {
  Kind,
  Location,
  MAX_POTIONS,
  newProgress,
  questsFor,
  Tile,
  xpToNext,
  type Progress,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { claimQuest, countForQuests, refreshQuests } from './quests.js';
import { World } from './world.js';

const DAY = '2026-12-23';

/** A player next to the reeve with these missions. */
function visit(count: number, progress: Partial<Progress> = {}) {
  const { instance, player } = new World(Location.mootHall).join(
    {
      ...newProgress(),
      quests: { day: DAY, list: [{ id: 'drowners', count, claimed: false }] },
      ...progress,
    },
    'mage',
  );
  const at = instance.map.tiles.indexOf(Tile.reeve);
  const { width } = instance.map;
  Object.assign(player, { x: (at % width) + 0.5, y: Math.floor(at / width) + 1.5 });
  return { instance, player };
}

test('a new day brings new missions for the level, and the same day changes nothing', () => {
  const { player } = visit(4);
  const before = player.progress.quests;
  refreshQuests(player, DAY);
  expect(player.progress.quests).toBe(before);
  player.progress.level = 20;
  refreshQuests(player, '2026-12-24');
  expect(player.progress.quests).toEqual(questsFor('2026-12-24', 20));
});

test('missions unknown to this version are replaced', () => {
  const list = [{ id: 'gone', count: 1, claimed: false }];
  const { player } = visit(0, { quests: { day: DAY, list } });
  refreshQuests(player, DAY);
  expect(player.progress.quests).toEqual(questsFor(DAY, 1));
});

test('the last kill of a mission is saved at once', () => {
  const { player } = visit(8);
  const kill = { kind: Kind.drowner, rank: 'regular', zone: 'Meadows' } as const;
  countForQuests(player, kill);
  expect(player.mustSave).toBe(false);
  countForQuests(player, kill);
  expect(player.progress.quests.list[0]?.count).toBe(10);
  expect(player.mustSave).toBe(true);
});

test('a finished mission pays once', () => {
  const { instance, player } = visit(10, { level: 10 });
  claimQuest(instance, player, 0);
  const paid = { xp: Math.round(xpToNext(10) * 0.1), healthPotions: 3, manaPotions: 2 };
  expect(player.progress).toMatchObject(paid);
  expect(player.progress.quests.list[0]?.claimed).toBe(true);
  expect(player.mustSave).toBe(true);
  claimQuest(instance, player, 0);
  expect(player.progress).toMatchObject(paid);
});

test('nothing is paid for an unfinished or missing mission, or away from the reeve', () => {
  const unfinished = visit(9);
  claimQuest(unfinished.instance, unfinished.player, 0);
  claimQuest(unfinished.instance, unfinished.player, 7);
  expect(unfinished.player.progress.xp).toBe(0);

  const away = visit(10);
  away.player.y += 3;
  claimQuest(away.instance, away.player, 0);
  expect(away.player.progress.xp).toBe(0);
  const { instance: town } = new World(Location.town).join(newProgress(), 'mage');
  claimQuest(town, away.player, 0);
  expect(away.player.progress.xp).toBe(0);
});

test('potions that do not fit lie next to the player', () => {
  const { instance, player } = visit(10, { healthPotions: MAX_POTIONS });
  claimQuest(instance, player, 0);
  expect(player.progress.healthPotions).toBe(MAX_POTIONS);
  expect(player.drops).toMatchObject([{ item: { id: 'potion-health' } }]);
});

test('killing a monster in the world counts', () => {
  const { instance, player } = new World(Location.outlands).join(newProgress(), 'mage');
  const drowner = [...instance.monsters].find(({ kind }) => kind === Kind.drowner);
  if (!drowner) throw new Error('No drowner');
  const list = [{ id: 'drowners', count: 0, claimed: false }];
  player.progress.quests = { day: DAY, list };
  Object.assign(player, { x: drowner.x + 1, y: drowner.y });
  drowner.hp = 1;
  instance.queueShot(player, Math.PI);
  for (let i = 0; i < 20 && instance.monsters.has(drowner); i++) instance.tick();
  expect(player.progress.quests.list[0]?.count).toBe(1);
});
