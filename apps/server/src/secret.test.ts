import {
  CLASSES,
  DUNGEONS,
  Kind,
  Location,
  MONSTERS,
  newProgress,
  Tile,
  type ClassId,
  type DungeonLocation,
  type Vector,
} from '@damn/shared';
import { afterEach, expect, test, vi } from 'vitest';
import { duel, enterArena } from './arenaBot.js';
import { SECRET_ROLLS } from './loot.js';
import type { Monster } from './monsters.js';
import { World, type Instance, type Player } from './world.js';

afterEach(() => void vi.restoreAllMocks());

const enter = (location: DungeonLocation) => new World(location).join(newProgress(), 'mage');
const count = ({ map }: Instance, tile: Tile) => map.tiles.filter((other) => other === tile).length;
const bosses = ({ monsters }: Instance) =>
  [...monsters].filter(({ home }) => home.isBoss).map(({ kind }) => kind);
const kill = (instance: Instance, killer: Player, monster: Monster) => {
  // A boss is past all its rites.
  Object.assign(monster, { hp: 0.001, phase: 9 });
  Object.assign(killer, { x: monster.x, y: monster.y - 0.5, hp: 1e6, charge: 1 });
  monster.attackers.add(killer);
  // As a projectile would.
  (instance as unknown as { hit(target: Monster, by: Player, damage: number): void }).hit(
    monster,
    killer,
    1e6,
  );
};

test('the third egg breaks the wall in front of the Firebird', () => {
  const { instance } = enter(Location.nest);
  const { map } = instance;
  const eggs: Vector[] = [...map.tiles].flatMap((tile, i) =>
    tile === Tile.paintedEgg ? [{ x: i % map.width, y: Math.floor(i / map.width) }] : [],
  );
  const beside = ({ x, y }: Vector) => ({ x: x + 0.5, y: y + 1.5 });
  instance.touch({ x: 1, y: 1 });
  expect(count(instance, Tile.paintedEgg)).toBe(3);
  for (const [i, egg] of eggs.entries()) {
    expect(count(instance, Tile.crackedWall)).toBe(3);
    expect(bosses(instance)).toEqual([Kind['striga-mother']]);
    instance.touch(beside(egg));
    // The same one again changes nothing.
    instance.touch(beside(egg));
    expect(count(instance, Tile.hatchingEgg)).toBe(i + 1);
  }
  expect(count(instance, Tile.crackedWall)).toBe(0);
  expect(bosses(instance)).toEqual([Kind['striga-mother'], Kind.firebird]);
});

test('the death of the last elite wakes Chernobog', () => {
  const { instance, player } = enter(Location.bottom);
  const elites = [...instance.monsters].filter(({ species }) => species.rank === 'elite');
  for (const elite of elites) {
    expect(count(instance, Tile.crackedWall)).toBe(3);
    kill(instance, player, elite);
  }
  expect(count(instance, Tile.crackedWall)).toBe(0);
  expect(bosses(instance)).toEqual([Kind['well-bies'], Kind.chernobog]);
});

test('a dungeon without a secret has nothing to touch and its elites open nothing', () => {
  const { instance, player } = enter(Location.crypt);
  for (const monster of [...instance.monsters])
    if (monster.species.rank === 'elite') kill(instance, player, monster);
  expect(count(instance, Tile.crackedWall)).toBe(0);
  expect(bosses(instance)).toEqual([Kind['drowner-king']]);
});

test('a secret boss fights in its own arena, leaves more loot and opens the way out', () => {
  const { instance, boss, players, run, tiles } = enterArena(Location.nest, ['mage'], 1, true);
  const [player] = players as [Player];
  expect(boss.kind).toBe(Kind.firebird);
  run(100);
  expect(tiles(Tile.gate)).toBe(3);
  const before = player.drops.length;
  kill(instance, player, boss);
  expect(tiles(Tile.gate)).toBe(0);
  expect(instance.portals.size).toBe(1);
  expect(player.drops.length - before).toBeGreaterThan(SECRET_ROLLS);
  expect(player.progress.bosses).toEqual([Kind.firebird]);
});

const SECRETS = Object.entries(DUNGEONS).flatMap(([id, { secret }]) =>
  secret ? [[MONSTERS[secret.boss].name, Number(id) as DungeonLocation] as const] : [],
);
const PARTY: ClassId[] = ['warrior', 'archer', 'mage', 'herbalist'];

test.each(SECRETS)(
  'a party can beat the %s',
  (_name, location) => {
    expect([1, 2, 3].some((seed) => duel(location, PARTY, seed, true).isWon)).toBe(true);
  },
  60_000,
);

test.each(SECRETS.flatMap((secret) => CLASSES.map(({ id }) => [...secret, id] as const)))(
  'the %s of dungeon %i can be beaten alone by a careful %s with rare items',
  (_name, location, id) => {
    expect([1, 2, 3].some((seed) => duel(location, [id], seed, true, 'rare').isWon)).toBe(true);
  },
  60_000,
);
