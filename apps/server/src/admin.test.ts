import {
  ADMIN_ITEMS,
  DUNGEONS,
  ELIXIR_LIMITS,
  isBlocked,
  Kind,
  Location,
  MAX_LEVEL,
  newProgress,
  ZONES,
  zoneAt,
  type AdminOrder,
  type Carriable,
  type DungeonLocation,
  type Elixirs,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { obey } from './admin.js';
import { hurt, playerStats, wither } from './combat.js';
import type { Inventory } from './items.js';
import { World } from './world.js';

function join(start: Location = Location.town) {
  const world = new World(start);
  const playing = { accountId: 1, character: 1, ...world.join(newProgress(), 'mage') };
  const given: Carriable[] = [];
  const drunk: Elixirs[] = [];
  const inventory = {
    give: (_: unknown, item: Carriable) => given.push(item),
    setElixirs: (_: unknown, elixirs: Elixirs) => drunk.push(elixirs),
  } as unknown as Inventory;
  const order = (order: AdminOrder, value: number) =>
    obey(playing, { order, value }, inventory, (to) => {
      playing.instance = world.travel(playing.instance, playing.player, to);
    });
  return { world, playing, player: playing.player, given, drunk, order };
}

const isStuck = ({ playing: { instance }, player }: ReturnType<typeof join>) =>
  isBlocked(instance.map, player.x, player.y);

test('an admin takes any level, and the health that comes with it', () => {
  const { player, order } = join();
  player.progress.xp = 5;
  order('level', 30);
  expect(player.progress).toMatchObject({ level: 30, xp: 0 });
  expect(player.hp).toBe(playerStats(player).hp);
  expect(player.mustSave).toBe(true);
  for (const wrong of [0, MAX_LEVEL + 1]) order('level', wrong);
  expect(player.progress.level).toBe(30);
});

test('the highest stats are the highest level with all elixirs, and can be taken back', () => {
  const { player, drunk, order } = join();
  order('stats', 1);
  expect(player.progress.level).toBe(MAX_LEVEL);
  order('stats', 0);
  expect(player.progress.level).toBe(1);
  expect(drunk).toEqual([ELIXIR_LIMITS.mage, {}]);
});

test('an immortal loses no HP until that is over', () => {
  const { player, order } = join();
  const { hp } = player;
  order('immortal', 1);
  expect(hurt(player, 1e6)).toBe(false);
  expect(wither(player, 100)).toBe(false);
  expect(player.hp).toBe(hp);
  order('immortal', 0);
  expect(hurt(player, 1e6)).toBe(true);
});

test('any item can be given, and nothing that does not exist', () => {
  const { given, order } = join();
  order('give', 0);
  order('give', ADMIN_ITEMS.length - 1);
  order('give', ADMIN_ITEMS.length);
  expect(given).toEqual([ADMIN_ITEMS[0], ADMIN_ITEMS.at(-1)]);
});

test('every place can be reached from the town', () => {
  for (const to of Object.values(Location)) {
    const game = join();
    game.order('travel', to);
    expect(game.playing.instance.location).toBe(to);
    expect(game.playing.instance.players).toContain(game.player);
    expect(isStuck(game)).toBe(false);
  }
  const { playing, order } = join();
  order('travel', 200);
  expect(playing.instance.location).toBe(Location.town);
});

test('every zone can be reached, away from monsters', () => {
  const game = join();
  const { playing, player, order } = game;
  ZONES.forEach(({ name }, i) => {
    order('zone', i);
    const { instance } = playing;
    expect(instance.location).toBe(Location.outlands);
    const centre = instance.map.width / 2;
    expect(zoneAt(Math.hypot(player.x - centre, player.y - centre)).name).toBe(name);
    expect(isStuck(game)).toBe(false);
    expect(player.arrival).toBeGreaterThan(0);
  });
});

test('the way to a boss ends in front of its arena, in sight of it', () => {
  for (const location of Object.keys(DUNGEONS).map(Number) as DungeonLocation[]) {
    const game = join();
    const { playing, player, order } = game;
    order('boss', location);
    const { instance } = playing;
    expect(instance.location).toBe(location);
    const near = instance.near(player).map(({ kind }) => kind);
    expect(near).toContain(DUNGEONS[location].boss);
    expect(isStuck(game)).toBe(false);

    // Asking again inside stays in the same copy.
    Object.assign(player, instance.startingPoint());
    order('boss', location);
    expect(playing.instance).toBe(instance);
    expect(instance.near(player).some(({ kind }) => kind === DUNGEONS[location].boss)).toBe(true);
  }
});

test('an admin never lands in a dungeon of someone else', () => {
  const { world, order, playing } = join();
  const other = world.join(newProgress(), 'mage');
  const theirs = world.travel(other.instance, other.player, { to: Location.crypt });
  order('travel', Location.crypt);
  expect(playing.instance.location).toBe(Location.crypt);
  expect(playing.instance).not.toBe(theirs);
});

test('a dungeon entered from the town leads out to the Outlands', () => {
  const game = join();
  const { world, playing, player, order } = game;
  order('travel', Location.crypt);
  expect(player.origin).toBeNull();
  const out = world.travel(playing.instance, player, { to: Location.outlands });
  expect(out.location).toBe(Location.outlands);
  expect(isBlocked(out.map, player.x, player.y)).toBe(false);
  expect([...out.players].every(({ kind }) => kind === Kind.player)).toBe(true);
});
