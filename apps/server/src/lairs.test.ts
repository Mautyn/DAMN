import {
  Location,
  MAX_LEVEL,
  MINIBOSS_XP,
  monsterXp,
  newProgress,
  type Vector,
} from '@damn/shared';
import { expect, test } from 'vitest';
import {
  GUARD_TICKS,
  isMiniboss,
  LAIR_TICKS,
  Lairs,
  PATIENCE_TICKS,
  planLairs,
  type Lair,
} from './lairs.js';
import { CHEST_ROLLS } from './loot.js';
import type { Monster, Spawn } from './monsters.js';
import { createOutlands } from './outlands.js';
import { World, type Instance, type Player } from './world.js';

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
    for (const { x, y } of all) {
      expect(Math.abs(x - lair.chest.x - 0.5)).toBeLessThanOrEqual(2);
      expect(Math.floor(y)).toBe(lair.chest.y + 1);
    }
  }
  expect(passerBy.drops).toEqual([]);
  // A tenth, because the monster is far too weak for this level.
  const worth = (MINIBOSS_XP * monsterXp(miniboss.level)) / 10;
  expect(player.progress.xp - xp).toBeCloseTo(worth, -1);
});

test('a lair starts again 5 minutes after its miniboss died, all at once', () => {
  const lairs = new Lairs();
  const [first, second] = guards as [Spawn, Spawn];
  lairs.bury(first, 0);
  lairs.bury(boss, 100);
  lairs.bury(second, 200);
  expect(lairs.openChests).toEqual([lair.chest]);
  expect(lairs.returning(99 + LAIR_TICKS, [])).toEqual([]);
  expect(lairs.returning(100 + LAIR_TICKS, [outside])).toEqual([first, boss, second]);
  expect(lairs.openChests).toEqual([]);
  expect(lairs.returning(101 + LAIR_TICKS, [])).toEqual([]);
});

test('guards come back sooner while the miniboss lives', () => {
  const lairs = new Lairs();
  const [first, second] = guards as [Spawn, Spawn];
  lairs.bury(first, 0);
  lairs.bury(second, 10);
  expect(lairs.returning(GUARD_TICKS - 1, [])).toEqual([]);
  expect(lairs.returning(GUARD_TICKS, [])).toEqual([first]);
  expect(lairs.returning(GUARD_TICKS + 10, [])).toEqual([second]);
});

test('nobody comes back on top of a player inside, unless the player never leaves', () => {
  const lairs = new Lairs();
  lairs.bury(boss, 0);
  expect(lairs.returning(LAIR_TICKS, [boss])).toEqual([]);
  expect(lairs.returning(LAIR_TICKS + PATIENCE_TICKS - 1, [boss])).toEqual([]);
  expect(lairs.returning(LAIR_TICKS + PATIENCE_TICKS, [boss])).toEqual([boss]);

  lairs.bury(boss, 0);
  expect(lairs.returning(LAIR_TICKS + 1, [boss])).toEqual([]);
  expect(lairs.returning(LAIR_TICKS + 2, [outside])).toEqual([boss]);
});

test('leaving the Outlands does not fill the chests again', () => {
  const world = new World(Location.outlands);
  const { instance, player } = world.join(newProgress(), 'mage');
  kill(
    instance,
    player,
    livingIn(instance).find(({ home }) => isMiniboss(home))!,
  );
  world.leave(instance, player);
  expect(world.instances.size).toBe(0);

  const { instance: next, player: again } = world.join(newProgress(), 'mage');
  expect(next).not.toBe(instance);
  expect(next.openChests).toEqual([lair.chest]);
  expect(livingIn(next)).toEqual([]);
  // A second copy has nothing to do with the first one.
  expect(new World(Location.outlands).join(newProgress(), 'mage').instance.openChests).toEqual([]);
  world.leave(next, again);
  // Time goes on while no copy is open.
  for (let i = 0; i < LAIR_TICKS; i++) world.tick();
  const { instance: last } = world.join(newProgress(), 'mage');
  expect(last.openChests).toEqual([]);
  expect(livingIn(last)).toHaveLength(lair.spawns.length);
});

test('every copy of the world has its lairs in the same places', () => {
  expect(planLairs(256, 5)).toEqual(planLairs(256, 5));
});
