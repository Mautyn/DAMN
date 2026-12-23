import {
  isDungeon,
  Location,
  MAX_LEVEL,
  monsterXp,
  newProgress,
  TICKS_PER_SECOND,
  xpShare,
  type Vector,
} from '@damn/shared';
import { afterEach, expect, test, vi } from 'vitest';
import { isMiniboss, Lairs, PATIENCE_TICKS, planLairs, type Lair } from './lairs.js';
import { CHEST_ROLLS } from './loot.js';
import { RESPAWN_TICKS, type Monster, type Spawn } from './monsters.js';
import { createOutlands } from './outlands.js';
import { MEMORY_TICKS, World, type Instance, type Player } from './world.js';

const [lair] = createOutlands().lairs as [Lair];
const boss = lair.spawns.find(isMiniboss) as Spawn;
const guards = lair.spawns.filter((spawn) => spawn !== boss);
const outside: Vector = { x: lair.left - 5, y: lair.top };

const livingIn = (instance: Instance) =>
  [...instance.monsters].filter(({ home }) => home.lair === lair);

/** Kills a monster of an instance the way a projectile does. */
function kill(instance: Instance, killer: Player, monster: Monster) {
  Object.assign(killer, { x: monster.x, y: monster.y, charge: 1, hp: 1e6 });
  monster.hp = 0.001;
  // Nobody else gets in the way of the shot.
  const others = [...instance.monsters].filter((other) => other !== monster);
  for (const other of others) instance.monsters.delete(other);
  instance.queueShot(killer, 0);
  for (let i = 0; i < 5 && instance.monsters.has(monster); i++) instance.tick();
  expect(instance.monsters.has(monster)).toBe(false);
  for (const other of others) instance.monsters.add(other);
}

test('the chest opens when the miniboss dies, for everyone who fought and for nobody else', () => {
  const world = new World(Location.outlands);
  const { instance, player } = world.join(newProgress(), 'mage');
  const { player: ally } = world.join(newProgress(), 'warrior');
  const { player: passerBy } = world.join(newProgress(), 'archer');
  const guard = livingIn(instance).find(({ home }) => !isMiniboss(home)) as Monster;
  kill(instance, player, guard);
  expect(instance.openChests).toEqual([]);

  const miniboss = livingIn(instance).find(({ home }) => isMiniboss(home)) as Monster;
  miniboss.attackers.add(ally);
  ally.progress.level = 20;
  // So that a new level does not take the XP away.
  player.progress.level = MAX_LEVEL - 1;
  const { drops } = player;
  const { xp } = player.progress;
  kill(instance, player, miniboss);
  expect(instance.openChests).toEqual([lair.chest]);
  for (const { drops: all } of [{ drops: player.drops.slice(drops.length) }, ally]) {
    expect(all.length).toBeGreaterThanOrEqual(CHEST_ROLLS);
    const elixirs = all.flatMap(({ item }) => (item.kind === 'elixir' ? [item.stat] : []));
    expect(elixirs).toHaveLength(1);
    expect(['speed', 'dexterity']).toContain(elixirs[0]);
    // In one bag right in front of the chest.
    for (const { x, y } of all.filter(({ item }) => item.kind !== 'potion')) {
      expect(x).toBe(lair.chest.x + 0.5);
      expect(Math.floor(y)).toBe(lair.chest.y + 1);
    }
  }
  expect(passerBy.drops).toEqual([]);
  // A tenth, because the monster is far too weak for this level.
  const worth = (xpShare(miniboss.species) * monsterXp(miniboss.level)) / 10;
  expect(player.progress.xp - xp).toBeCloseTo(worth, -1);
});

test('nobody returns to a lair whose miniboss died, and its chest stays open', () => {
  const lairs = new Lairs();
  const [first, second] = guards as [Spawn, Spawn];
  lairs.bury(first, 0);
  lairs.bury(boss, 100);
  lairs.bury(second, 200);
  for (const hours of [1, 24])
    expect(lairs.returning(hours * 3600 * TICKS_PER_SECOND, [outside])).toEqual([]);
  expect(lairs.openChests).toEqual([lair.chest]);
});

test('guards come back while the miniboss lives', () => {
  const lairs = new Lairs();
  const [first, second] = guards as [Spawn, Spawn];
  lairs.bury(first, 0);
  lairs.bury(second, 10);
  expect(lairs.returning(RESPAWN_TICKS - 1, [])).toEqual([]);
  expect(lairs.returning(RESPAWN_TICKS, [])).toEqual([first]);
  expect(lairs.returning(RESPAWN_TICKS + 10, [])).toEqual([second]);
  expect(lairs.returning(RESPAWN_TICKS + 11, [])).toEqual([]);
});

test('nobody comes back on top of a player inside, unless the player never leaves', () => {
  const lairs = new Lairs();
  const [guard] = guards as [Spawn];
  lairs.bury(guard, 0);
  expect(lairs.returning(RESPAWN_TICKS, [guard])).toEqual([]);
  expect(lairs.returning(RESPAWN_TICKS + PATIENCE_TICKS - 1, [guard])).toEqual([]);
  expect(lairs.returning(RESPAWN_TICKS + PATIENCE_TICKS, [guard])).toEqual([guard]);

  lairs.bury(guard, 0);
  expect(lairs.returning(RESPAWN_TICKS + 1, [guard])).toEqual([]);
  expect(lairs.returning(RESPAWN_TICKS + 2, [outside])).toEqual([guard]);
});

test('a cleared lair stays cleared after a visit to town, until the world is forgotten', () => {
  const world = new World(Location.outlands);
  const { instance, player } = world.join(newProgress(), 'mage');
  kill(instance, player, livingIn(instance).find(({ home }) => isMiniboss(home)) as Monster);

  // The player is alone, so every trip closes the copy.
  let outlands = instance;
  for (let trip = 0; trip < 3; trip++) {
    const town = world.travel(outlands, player, { to: Location.town });
    expect([...world.instances]).toEqual([town]);
    for (let i = 0; i < MEMORY_TICKS - 1; i++) world.tick();
    const next = world.travel(town, player, { to: Location.outlands });
    expect(next).not.toBe(outlands);
    expect(next.openChests).toEqual([lair.chest]);
    expect(livingIn(next)).toEqual([]);
    outlands = next;
  }
  // Another world has nothing to do with this one.
  expect(new World(Location.outlands).join(newProgress(), 'mage').instance.openChests).toEqual([]);

  world.leave(outlands, player);
  for (let i = 0; i < MEMORY_TICKS; i++) world.tick();
  const { instance: last } = world.join(newProgress(), 'mage');
  expect(last.openChests).toEqual([]);
  expect(livingIn(last)).toHaveLength(lair.spawns.length);
});

afterEach(() => vi.restoreAllMocks());

test('elixirs drop in the Cinderlands, the Blacklands and their dungeons', () => {
  const dropsElixir = (location: Location, distance: number) => {
    const { instance, player } = new World(location).join(newProgress(), 'mage');
    const centre = isDungeon(location) ? { x: 0, y: 0 } : { x: 512, y: 512 };
    const away = ({ home }: Monster) => Math.hypot(home.x - centre.x, home.y - centre.y);
    const monster = [...instance.monsters]
      .filter(({ home }) => !home.lair && !home.isBoss)
      .sort((a, b) => away(a) - away(b))
      .find((other) => away(other) > distance) as Monster;
    monster.attackers.add(player);
    // Every roll succeeds, which would also change how the monster and the shot move.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    instance['kill'](monster);
    vi.restoreAllMocks();
    return player.drops.some(({ item }) => item.kind === 'elixir');
  };
  expect(dropsElixir(Location.outlands, 20)).toBe(false);
  expect(dropsElixir(Location.outlands, 305)).toBe(true);
  expect(dropsElixir(Location.outlands, 430)).toBe(true);
  expect(dropsElixir(Location.crypt, 0)).toBe(false);
  expect(dropsElixir(Location.nest, 0)).toBe(true);
  expect(dropsElixir(Location.bottom, 0)).toBe(true);
});

test('every copy of the world has its lairs in the same places', () => {
  expect(planLairs(512, 5)).toEqual(planLairs(512, 5));
});
