import { Location, newProgress, TELEPORT_TICKS } from '@damn/shared';
import { expect, test } from 'vitest';
import { passageNear, startTeleport } from './travel.js';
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
