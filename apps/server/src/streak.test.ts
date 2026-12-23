import {
  Kind,
  Location,
  monsterXp,
  newProgress,
  STREAK,
  streakBonus,
  TICKS_PER_SECOND,
  TileMap,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { rewardKill, shotsPerTick, speedOf } from './combat.js';
import { createMonster } from './monsters.js';
import { Instance, World } from './world.js';

const HOME = { x: 50, y: 50, kind: Kind.drowner, level: 1 };

function start() {
  let id = 0;
  const world = new World(Location.town);
  const { player } = world.join({ ...newProgress(), level: 20 }, 'archer');
  const instance = new Instance(() => ++id, new TileMap(100, 100), []);
  instance.enter(player, { x: 10, y: 10 });
  instance.effectsNear(player);
  const kill = (level = 20) => rewardKill(player, createMonster(1, { ...HOME, level }));
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) instance.tick();
  };
  const told = () =>
    instance.effectsNear(player).flatMap((message) => (message.t === 'streak' ? [message] : []));
  return { world, instance, player, kill, run, told };
}

test('kills one after another make a player faster and give more XP', () => {
  const { instance, player, kill } = start();
  const speed = speedOf(player);
  const shots = shotsPerTick(player);
  kill();
  expect(speedOf(player)).toBe(speed);
  expect(player.progress.xp).toBe(monsterXp(20));
  kill();
  const bonus = streakBonus(2);
  expect(speedOf(player)).toBeCloseTo(speed * bonus.speed);
  expect(shotsPerTick(player)).toBeCloseTo(shots * bonus.fireRate);
  expect(player.progress.xp).toBe(monsterXp(20) + Math.round(monsterXp(20) * bonus.xp));
  // The client predicts with the very same numbers.
  const status = instance.effectsNear(player).find(({ t }) => t === 'status');
  expect(status).toMatchObject({ speed: bonus.speed, fireRate: bonus.fireRate });
});

test('a streak ends some time after the last kill, and the player learns about it', () => {
  const { player, kill, run, told } = start();
  kill();
  kill();
  expect(told()).toEqual([{ t: 'streak', kills: 2 }]);
  run(STREAK.ticks - 1);
  expect(told()).toEqual([]);
  // One more kill starts the time again.
  kill();
  run(TICKS_PER_SECOND);
  expect(player.streak.kills).toBe(3);
  expect(told()).toEqual([{ t: 'streak', kills: 3 }]);
  run(STREAK.ticks);
  expect(player.streak.kills).toBe(0);
  expect(told()).toEqual([{ t: 'streak', kills: 0 }]);
});

test('going to another place ends a streak', () => {
  const { world, instance, player, kill } = start();
  kill();
  kill();
  world.travel(instance, player, { to: Location.town });
  expect(player.streak.kills).toBe(0);
});
