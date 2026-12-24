import {
  ARRIVAL_TICKS,
  FOLLOW_PAUSE_TICKS,
  Kind,
  Location,
  newProgress,
  TELEPORT_TICKS,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { createMonster } from './monsters.js';
import { passageNear, startFollowing, startTeleport, whereaboutsOf } from './travel.js';
import { INSTANCE_CAPACITY, World } from './world.js';

const join = (location: Location) => new World(location).join(newProgress(), 'mage');
const up = { x: 0, y: -1 };

test('the wells of the town and the Outlands are within reach', () => {
  const { instance: town, player } = join(Location.town);
  Object.assign(player, { x: 24.5, y: 17.4 });
  expect(passageNear(town, player)).toEqual({ to: Location.outlands });

  const { instance: outlands, player: other } = join(Location.outlands);
  Object.assign(other, { x: 512.5, y: 520.4 });
  expect(passageNear(outlands, other)).toEqual({ to: Location.town });
});

test('a player reaches the well with the steps still waiting', () => {
  const { instance, player } = join(Location.town);
  Object.assign(player, { x: 24.5, y: 18.5 });
  expect(passageNear(instance, player)).toBeNull();
  for (let i = 0; i < 3; i++) instance.queueStep(player, up);
  expect(passageNear(instance, player)).toEqual({ to: Location.outlands });
});

test('the teleport charges for its full time and cannot be restarted', () => {
  const { instance, player } = join(Location.outlands);
  startTeleport(instance, player);
  for (let i = 0; i < TELEPORT_TICKS - 1; i++) {
    instance.tick();
    startTeleport(instance, player);
  }
  expect(player.teleport).toBe(1);
  instance.tick();
  expect(player.teleport).toBe(0);
});

test('walking stops the teleport to town', () => {
  const { instance, player } = join(Location.outlands);
  // A step sent before the teleport, still waiting, does not stop it.
  instance.queueStep(player, up);
  startTeleport(instance, player);
  instance.tick();
  expect(player.teleport).toBe(TELEPORT_TICKS - 1);
  // Neither does standing still.
  instance.queueStep(player, { x: 0, y: 0 });
  expect(player.teleport).toBe(TELEPORT_TICKS - 1);

  instance.queueStep(player, up);
  expect(player.teleport).toBeNull();
  startTeleport(instance, player);
  expect(player.teleport).toBe(TELEPORT_TICKS);
});

test('there is no teleport to town in town', () => {
  const { instance, player } = join(Location.town);
  startTeleport(instance, player);
  expect(player.teleport).toBeNull();
});

test('a journey leaves waiting actions behind and does not heal outside of town', () => {
  const world = new World(Location.town);
  const { instance, player } = world.join(newProgress(), 'mage');
  player.hp = 5;
  instance.queueStep(player, up);
  const outlands = world.travel(instance, player, { to: Location.outlands });
  expect(player).toMatchObject({ hp: 5, queue: [], shots: [], teleport: null, mustSave: true });
  expect([...world.instances]).toEqual([outlands]);
  expect([...outlands.players]).toEqual([player]);
});

test('a traveller meets others, or gets a new copy when the first is full', () => {
  const world = new World(Location.outlands);
  const { instance } = world.join(newProgress(), 'mage');
  const travel = () => {
    const joined = world.join(newProgress(), 'mage');
    const town = world.travel(joined.instance, joined.player, { to: Location.town });
    return { town, player: joined.player };
  };
  const { town, player } = travel();
  for (let i = 1; i < INSTANCE_CAPACITY; i++) expect(travel().town).toBe(town);
  const second = travel();
  expect(second.town).not.toBe(town);
  expect(world.travel(town, player, { to: Location.outlands })).toBe(instance);
});

/** Two players in the same copy of a location, far from each other. */
function apart(location: Location = Location.outlands) {
  const world = new World(location);
  const { instance, player } = world.join(newProgress(), 'mage');
  const friend = world.join(newProgress(), 'archer').player;
  // Next to the starting point, where no monster lives.
  Object.assign(player, { x: 505, y: 512 });
  Object.assign(friend, { x: 520, y: 512 });
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) instance.tick();
  };
  return { world, instance, player, friend, run };
}

test('a player teleports to where the other one is by then', () => {
  const { instance, player, friend, run } = apart();
  startFollowing(instance, player, friend.id);
  run(TELEPORT_TICKS - 1);
  expect(player).toMatchObject({ x: 505, teleport: 1 });
  expect(instance.snapshot(player)).toMatchObject({ teleport: 1, follows: true });
  friend.y = 515;
  run(1);
  expect(player).toMatchObject({ x: 520, y: 515, teleport: null, follows: null });
  expect(instance.snapshot(player)).toMatchObject({ teleport: 0, follows: false });

  // Not again right away.
  player.x = 505;
  startFollowing(instance, player, friend.id);
  expect(player.teleport).toBeNull();
  run(FOLLOW_PAUSE_TICKS);
  startFollowing(instance, player, friend.id);
  expect(player.teleport).toBe(TELEPORT_TICKS);
});

test('walking, a fight and the other one leaving stop the teleport to a player', () => {
  const { world, instance, player, friend, run } = apart();
  const start = () => {
    startFollowing(instance, player, friend.id);
    expect(player.teleport).toBe(TELEPORT_TICKS);
  };
  start();
  instance.queueStep(player, up);
  expect(player.teleport).toBeNull();
  run(1);

  start();
  player.combat = 3;
  run(1);
  expect(player.teleport).toBeNull();
  startFollowing(instance, player, friend.id);
  expect(player.teleport).toBeNull();
  run(2);

  start();
  world.travel(instance, friend, { to: Location.town });
  run(1);
  expect(player.teleport).toBeNull();
  expect(player.x).toBe(505);
});

test('the teleport to town takes the place of the one to a player, and the other way round', () => {
  const { instance, player, friend, run } = apart();
  startFollowing(instance, player, friend.id);
  run(5);
  startTeleport(instance, player);
  expect(player).toMatchObject({ teleport: TELEPORT_TICKS, follows: null });
  run(5);
  startFollowing(instance, player, friend.id);
  expect(player).toMatchObject({ teleport: TELEPORT_TICKS, follows: friend });
});

test.each([Location.town, Location.crypt])(
  'nobody teleports to players in location %i',
  (place) => {
    const { instance, player, friend } = apart(place);
    // In a dungeon the second player gets a copy of the same kind, so put both in one.
    instance.players.add(friend);
    startFollowing(instance, player, friend.id);
    expect(player.teleport).toBeNull();
    expect(whereaboutsOf(instance, player)).toBeNull();
  },
);

test('nobody teleports to themselves or to someone who is not there', () => {
  const { instance, player } = apart();
  startFollowing(instance, player, player.id);
  startFollowing(instance, player, 4_000_000);
  expect(player.teleport).toBeNull();
});

test('a player learns where the others in the Outlands are, but nothing about their HP', () => {
  const { instance, player, friend } = apart();
  expect(whereaboutsOf(instance, player)).toEqual({
    t: 'whereabouts',
    players: [{ id: friend.id, x: 520, y: 512, level: 1 }],
    pause: 0,
    isFighting: false,
  });
  friend.isDead = true;
  expect(whereaboutsOf(instance, player)?.players).toEqual([]);
});

test('monsters leave whoever has just arrived alone until the first attack', () => {
  const { instance, player, friend, run } = apart();
  startFollowing(instance, player, friend.id);
  run(TELEPORT_TICKS);
  expect(player.arrival).toBe(ARRIVAL_TICKS);
  // The other one is out of the way now, and a monster stands next to the player.
  Object.assign(friend, { x: 400, y: 400 });
  const { x, y } = player;
  const monster = createMonster(4_000_000, { x: x + 2, y, level: 1, kind: Kind.drowner });
  instance.monsters.add(monster);
  const { hp } = player;
  run(ARRIVAL_TICKS - 1);
  expect(monster.target).toBeNull();
  expect(player.hp).toBe(hp);

  instance.queueShot(player, Math.PI);
  run(3);
  expect(player.arrival).toBe(0);
  expect(monster.target).toBe(player);
});
