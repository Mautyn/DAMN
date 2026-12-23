import {
  Kind,
  Location,
  monsterHp,
  MONSTERS,
  nemesisDamage,
  nemesisHp,
  newProgress,
  Tile,
  TileMap,
  type MonsterKind,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { damageOf } from './combat.js';
import { RESPAWN_TICKS, type Monster } from './monsters.js';
import { Instance, World, type Player } from './world.js';

const HOME = { x: 50, y: 20, level: 3, kind: Kind.ghoul as MonsterKind };
const HP = monsterHp(MONSTERS[Kind.ghoul].hp, HOME.level);

function outlands(home = HOME, location: Location = Location.outlands) {
  let id = 0;
  const map = new TileMap(100, 100);
  const instance = new Instance(() => ++id, map, [home], location);
  const calm = () => {
    // Nobody attacks unless the test says so.
    for (const monster of instance.monsters)
      monster.species = { ...monster.species, speed: 0, detection: 0, pattern: [] };
  };
  calm();
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      instance.tick();
      calm();
    }
  };
  const crowned = () => [...instance.monsters].filter(({ crown }) => crown);
  return { instance, map, run, crowned };
}

let lastPlayer = 1000;
function createPlayer(points = 100) {
  const { player } = new World().join({ ...newProgress(), level: 3, points }, 'warrior');
  player.id = ++lastPlayer;
  return player;
}
/** Safely away from the monster. */
const visit = (instance: Instance, player: Player) => instance.enter(player, { x: 80, y: 80 });

/** One hit through the same method as every projectile. */
function strike(instance: Instance, target: Player | Monster, attacker: Player | Monster) {
  target.hp = 0.01;
  (instance as unknown as { hit(...args: unknown[]): void }).hit(target, attacker, 1000);
}

/** Lets the only monster kill this player, who then goes to town. */
function die({ instance }: ReturnType<typeof outlands>, player: Player) {
  const [killer] = instance.monsters;
  if (!killer) throw new Error('No monster');
  strike(instance, player, killer);
  instance.forget(player);
}

test('the killer gets a name and waits, stronger, while its victim is there', () => {
  const place = outlands();
  const { instance, run, crowned } = place;
  const player = createPlayer();
  visit(instance, player);
  die(place, player);
  const { nemesis } = player.progress;
  expect(nemesis).toMatchObject({ ...HOME, kills: 1, stake: { points: 10, luck: 10 } });
  expect(player.death?.nemesis).toEqual({ name: nemesis?.name, kills: 1 });
  run(1);
  expect(crowned()).toEqual([]);

  visit(instance, player);
  run(1);
  expect(crowned()).toMatchObject([
    { kind: Kind.ghoul, maxHp: Math.round(HP * nemesisHp(1, 'regular')) },
  ]);
  expect(instance.monsters.size).toBe(1);
  expect(instance.crownedNear(player)).toEqual([]);
  Object.assign(player, { x: 52, y: 20 });
  const [monster] = instance.monsters;
  const name = nemesis?.name;
  expect(instance.crownedNear(player)).toEqual([{ id: monster?.id, name, isOwn: true }]);

  instance.forget(player);
  expect([...instance.monsters]).toMatchObject([{ crown: null, hp: HP, maxHp: HP }]);
});

test('revenge gives back what was lost and always leaves an item', () => {
  const place = outlands();
  const { instance, run, crowned } = place;
  const player = createPlayer();
  visit(instance, player);
  die(place, player);
  expect(player.progress).toMatchObject({ points: 90, luck: 90 });
  visit(instance, player);
  run(1);
  const [monster] = crowned();
  if (!monster) throw new Error('No nemesis');
  strike(instance, monster, player);
  expect(player.progress).toMatchObject({ luck: 100, nemesis: null });
  expect(player.progress.points).toBeGreaterThan(100);
  expect(player.drops.some(({ item }) => item.kind !== 'potion')).toBe(true);
  // An ordinary one comes back in its place.
  run(RESPAWN_TICKS + 1);
  expect([...instance.monsters]).toMatchObject([{ crown: null, maxHp: HP }]);
});

test('killed by others, it comes back with its crown', () => {
  const place = outlands();
  const { instance, run, crowned } = place;
  const player = createPlayer();
  const other = createPlayer();
  visit(instance, player);
  die(place, player);
  visit(instance, player);
  visit(instance, other);
  run(1);
  const [monster] = crowned();
  if (!monster) throw new Error('No nemesis');
  strike(instance, monster, other);
  expect(player.progress.nemesis).not.toBeNull();
  run(10);
  expect(crowned()).toEqual([]);
  run(RESPAWN_TICKS);
  expect(crowned()).toHaveLength(1);
  expect(instance.monsters.size).toBe(1);
});

test('it is there even when nobody lives in its place, and leaves with its owner', () => {
  const place = outlands();
  const player = createPlayer();
  visit(place.instance, player);
  die(place, player);
  const { instance, map, run, crowned } = outlands({ ...HOME, kind: Kind.wolf, x: 30 });
  // The map may have changed since.
  map.fill(Tile.logWall, 48, 17, 5, 5);
  visit(instance, player);
  run(1);
  expect(crowned()).toHaveLength(1);
  const [guest] = crowned();
  if (!guest) throw new Error('No nemesis');
  expect(Math.hypot(guest.x - HOME.x, guest.y - HOME.y)).toBeLessThan(6);
  expect(instance.monsters.size).toBe(2);
  instance.forget(player);
  expect(instance.monsters.size).toBe(1);

  // A guest that is killed for good does not come back.
  visit(instance, player);
  run(1);
  const [again] = crowned();
  if (!again) throw new Error('No nemesis');
  strike(instance, again, player);
  run(RESPAWN_TICKS + 1);
  expect([...instance.monsters]).toMatchObject([{ kind: Kind.wolf }]);
});

test('one that kills again remembers it and grows', () => {
  const place = outlands();
  const { instance, run, crowned } = place;
  const player = createPlayer();
  visit(instance, player);
  die(place, player);
  const name = player.progress.nemesis?.name;
  visit(instance, player);
  run(1);
  die(place, player);
  expect(player.progress.nemesis).toMatchObject({
    name,
    kills: 2,
    stake: { points: 19, luck: 20 },
  });
  visit(instance, player);
  run(1);
  expect(crowned()).toMatchObject([{ maxHp: Math.round(HP * nemesisHp(2, 'regular')) }]);
});

test('from a dungeon it follows the player to the well outside', () => {
  const place = outlands(HOME, Location.crypt);
  const player = createPlayer();
  visit(place.instance, player);
  player.origin = { instance: place.instance, x: 70, y: 71 };
  die(place, player);
  expect(player.progress.nemesis).toMatchObject({ kind: Kind.ghoul, x: 70, y: 71 });
});

test('a boss and deep water do not become a nemesis, and leave the old one alone', () => {
  const place = outlands();
  const player = createPlayer();
  visit(place.instance, player);
  die(place, player);
  const { nemesis } = player.progress;
  const lair = outlands({ ...HOME, kind: Kind['drowner-king'] });
  visit(lair.instance, player);
  die(lair, player);
  expect(player.progress.nemesis).toBe(nemesis);
  expect(player.death?.nemesis).toBeNull();
});

test('a nemesis hits harder', () => {
  const place = outlands();
  const { instance, run, crowned } = place;
  const player = createPlayer();
  visit(instance, player);
  die(place, player);
  visit(instance, player);
  run(1);
  const [monster] = crowned();
  const [attack] = MONSTERS[Kind.ghoul].pattern;
  if (!monster || !attack) throw new Error('No nemesis');
  const ordinary = damageOf({ ...monster, crown: null }, attack);
  expect(damageOf(monster, attack) / ordinary).toBeCloseTo(nemesisDamage(1));
});
