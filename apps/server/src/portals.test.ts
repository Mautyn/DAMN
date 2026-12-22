import { DUNGEON_CAPACITY, Kind, Location, newProgress, PORTAL_TICKS } from '@damn/shared';
import { afterEach, expect, test, vi } from 'vitest';
import { createMonster, type Monster } from './monsters.js';
import { passageNear } from './travel.js';
import { OPENING_CHANCE, World, type Instance, type Player } from './world.js';

const SPOT = { x: 256.5, y: 280.5 };

afterEach(() => void vi.restoreAllMocks());

/** A player next to an open well to the Sunken Crypt. */
function besideWell() {
  const world = new World(Location.outlands);
  const { instance: outlands, player } = world.join(newProgress(), 'mage');
  Object.assign(player, SPOT);
  const portal = outlands.open(Location.crypt, { x: 257, y: 281 }, PORTAL_TICKS);
  return { world, outlands, player, portal };
}

function go(world: World, from: Instance, player: Player) {
  const passage = passageNear(from, player);
  if (!passage) throw new Error('Nowhere to go');
  return world.travel(from, player, passage);
}

/** Kills a monster of an instance the way a projectile does. */
function kill(instance: Instance, killer: Player, monster: Monster) {
  // Too sore to heal before the shot arrives.
  Object.assign(monster, { hp: 0.001, sore: 100 });
  // Nobody else gets in the way of the shot.
  instance.monsters.clear();
  instance.monsters.add(monster);
  Object.assign(killer, { x: monster.x, y: monster.y, charge: 1 });
  instance.queueShot(killer, 0);
  for (let i = 0; i < 5 && instance.monsters.has(monster); i++) instance.tick();
  expect(instance.monsters.has(monster)).toBe(false);
}

function killBoss(dungeon: Instance, killer: Player) {
  const boss = [...dungeon.monsters].find(({ home }) => home.isBoss) as Monster;
  kill(dungeon, killer, boss);
}

test('the way out opens when the boss dies and leads to where the player entered', () => {
  const { world, outlands, player } = besideWell();
  // Keeps the copy of the Outlands open.
  world.join(newProgress(), 'warrior');
  const dungeon = go(world, outlands, player);
  expect(dungeon.location).toBe(Location.crypt);
  expect(passageNear(dungeon, player)).toBeNull();

  killBoss(dungeon, player);
  expect(passageNear(dungeon, player)).toMatchObject({ to: Location.outlands });
  expect(go(world, dungeon, player)).toBe(outlands);
  expect(player).toMatchObject({ ...SPOT, origin: null });
  expect(world.instances.has(dungeon)).toBe(false);
});

test('the way out leads to the same place when the original copy has closed', () => {
  const { world, outlands, player } = besideWell();
  const dungeon = go(world, outlands, player);
  expect(world.instances.has(outlands)).toBe(false);

  killBoss(dungeon, player);
  const other = go(world, dungeon, player);
  expect(other).not.toBe(outlands);
  expect(other.location).toBe(Location.outlands);
  expect(other.players.has(player)).toBe(true);
  expect(player).toMatchObject(SPOT);
});

test('after a teleport to town the well of the town leads to the starting point', () => {
  const { world, outlands, player } = besideWell();
  const dungeon = go(world, outlands, player);
  const town = world.travel(dungeon, player, { to: Location.town });
  world.travel(town, player, { to: Location.outlands });
  expect(Math.abs(player.y - 256)).toBeLessThanOrEqual(1);
});

test('everyone who enters the same well meets, up to its capacity', () => {
  const { world, outlands, player, portal } = besideWell();
  const others = Array.from({ length: DUNGEON_CAPACITY }, () => {
    const joined = world.join(newProgress(), 'archer');
    expect(joined.instance).toBe(outlands);
    return Object.assign(joined.player, SPOT);
  });
  const dungeon = go(world, outlands, player);
  for (const other of others.slice(1)) {
    expect(portal.isFull).toBe(false);
    expect(go(world, outlands, other)).toBe(dungeon);
  }
  expect(portal.isFull).toBe(true);
  // Someone leaves, so there is room again.
  world.travel(dungeon, player, { to: Location.town });
  expect(portal.isFull).toBe(false);
});

test('whoever enters after everyone has left gets a new dungeon', () => {
  const { world, outlands, player } = besideWell();
  const late = Object.assign(world.join(newProgress(), 'archer').player, SPOT);
  const first = go(world, outlands, player);
  world.leave(first, player);
  const second = go(world, outlands, late);
  expect(second).not.toBe(first);
  expect(world.instances.has(second)).toBe(true);
});

test('death in a dungeon leads to town, and the way back into it is forgotten', () => {
  const { world, outlands, player } = besideWell();
  const dungeon = go(world, outlands, player);
  // There is nothing in the way around the boss.
  const boss = [...dungeon.monsters].find(({ home }) => home.isBoss) as Monster;
  Object.assign(player, { x: boss.x + 2, y: boss.y });
  for (let i = 0; i < 400 && !player.isDead; i++) {
    player.hp = 0.001;
    dungeon.tick();
  }
  expect(player.isDead).toBe(true);
  const town = world.travel(dungeon, player, { to: Location.town });
  expect(town.location).toBe(Location.town);
  expect(player).toMatchObject({ isDead: false, origin: null });
});

test.each([
  ['an elite of the Deepwood opens a well when lucky', Kind.borovoy, OPENING_CHANCE - 0.01, true],
  ['an elite does not always open a well', Kind.borovoy, OPENING_CHANCE + 0.01, false],
  ['a regular monster never opens a well', Kind.wolf, 0, false],
  ['an elite of a zone without a dungeon opens no well', Kind.vodyanoy, 0, false],
])('%s', (_name, kind, roll, opens) => {
  const world = new World(Location.outlands);
  const { instance, player } = world.join(newProgress(), 'mage');
  const monster = createMonster(1_000_000, { ...SPOT, kind, level: 8 });
  vi.spyOn(Math, 'random').mockReturnValue(roll);
  kill(instance, player, monster);
  expect([...instance.portals].map(({ to }) => to)).toEqual(opens ? [Location.crypt] : []);
  if (!opens) return;

  expect(instance.portalsNear(player)).toHaveLength(1);
  player.x += 40;
  expect(instance.portalsNear(player)).toEqual([]);
  // The tick of the kill has already passed.
  for (let i = 0; i < PORTAL_TICKS - 1; i++) instance.tick();
  expect(instance.portals.size).toBe(1);
  instance.tick();
  expect(instance.portals.size).toBe(0);
});

test('elites in a dungeon open no wells and nothing comes back to life', () => {
  const { world, outlands, player } = besideWell();
  const dungeon = go(world, outlands, player);
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const elite = [...dungeon.monsters].find(
    ({ species, home }) => species.rank === 'elite' && !home.isBoss,
  ) as Monster;
  kill(dungeon, player, elite);
  expect(dungeon.portals.size).toBe(0);
  for (let i = 0; i < 31 * 20; i++) dungeon.tick();
  expect(dungeon.monsters.size).toBe(0);
});
