import {
  fireRate,
  Kind,
  monsterDefence,
  monsterHp,
  MONSTERS,
  newProgress,
  playerDamage,
  reduceDamage,
  statsOf,
  TICKS_PER_SECOND,
  Tile,
  WEAPONS,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { createMonster, RESPAWN_TICKS } from './monsters.js';
import {
  INSTANCE_CAPACITY,
  MAX_QUEUED_STEPS,
  MAX_SAVED_STEPS,
  VIEW,
  World,
  type Player,
} from './world.js';

test('a full instance sends the next player to another copy', () => {
  const world = new World();
  const first = world.join(newProgress(), 'warrior');
  for (let i = 1; i < INSTANCE_CAPACITY; i++)
    expect(world.join(newProgress(), 'warrior').instance).toBe(first.instance);
  const next = world.join(newProgress(), 'warrior');
  expect(next.instance).not.toBe(first.instance);
  expect(first.instance.near(first.player)).not.toContain(next.player);

  world.leave(first.instance, first.player);
  expect(world.join(newProgress(), 'warrior').instance).toBe(first.instance);
});

test('an empty instance disappears', () => {
  const world = new World();
  const { instance, player } = world.join(newProgress(), 'warrior');
  world.leave(instance, player);
  expect(world.instances.size).toBe(0);
});

test('a player sees only what is near', () => {
  const world = new World();
  const { instance, player } = world.join(newProgress(), 'warrior');
  const { player: other } = world.join(newProgress(), 'warrior');
  const playersNear = (of: Player) => instance.near(of).filter(({ kind }) => kind === Kind.player);
  Object.assign(player, { x: 32, y: 32 });

  Object.assign(other, { x: 32 + VIEW.x, y: 32 - VIEW.y });
  expect(playersNear(player)).toEqual([player, other]);
  other.x += 0.1;
  expect(playersNear(player)).toEqual([player]);
  Object.assign(other, { x: 32, y: 32 + VIEW.y + 0.1 });
  expect(playersNear(player)).toEqual([player]);
});

const right = { x: 1, y: 0 };
const WARRIOR = statsOf('warrior', 1);
const STEP = WARRIOR.speed / TICKS_PER_SECOND;

/** A player on open ground. Where players enter there are roads, on which steps are longer. */
function joinOnGrass() {
  const world = new World();
  const { instance, player } = world.join(newProgress(), 'warrior');
  instance.map.tiles.fill(Tile.grass);
  return { world, instance, player };
}

/** Runs ticks and returns how far to the right the player got in each of them, in steps. */
function progress(world: World, player: Player, ticks: number, beforeTick?: (i: number) => void) {
  return Array.from({ length: ticks }, (_, i) => {
    const { x } = player;
    beforeTick?.(i);
    world.tick();
    return Math.round((player.x - x) / STEP);
  });
}

test('steps arriving unevenly become even movement', () => {
  const { world, instance, player } = joinOnGrass();
  const arrivals = [1, 0, 2, 0, 2, 1, 1, 0, 2, 1];
  const taken = progress(world, player, arrivals.length, (i) => {
    for (let n = 0; n < (arrivals[i] ?? 0); n++) instance.queueStep(player, right);
  });
  expect(taken).toEqual([1, 0, 1, 1, 1, 1, 1, 1, 1, 1]);
});

test('catches up after a network hiccup and acknowledges every step', () => {
  const { world, instance, player } = joinOnGrass();
  progress(world, player, 20);
  for (let i = 0; i < 4; i++) instance.queueStep(player, right);
  expect(progress(world, player, 3)).toEqual([3, 1, 0]);
  expect(instance.snapshot(player)).toMatchObject({ steps: 4, x: player.x });
});

test('a client that sends more steps than time allows does not walk faster', () => {
  const { world, instance, player } = joinOnGrass();
  let sent = 0;
  const taken = progress(world, player, 40, () => {
    for (let i = 0; i < 50; i++, sent++) instance.queueStep(player, right);
  });
  const total = taken.reduce((sum, steps) => sum + steps, 0);
  expect(total).toBeLessThanOrEqual(40);
  expect(player.queue.length).toBeLessThanOrEqual(MAX_QUEUED_STEPS);
  expect(player.steps).toBe(sent - player.queue.length);
});

test('time saved while standing allows only a short jump', () => {
  const { world, instance, player } = joinOnGrass();
  progress(world, player, 1000);
  for (let i = 0; i < 100; i++) instance.queueStep(player, right);
  expect(progress(world, player, 3)).toEqual([MAX_SAVED_STEPS, 1, 1]);
});

test('the well stops a player, however many steps are sent', () => {
  const world = new World();
  const { instance, player } = world.join(newProgress(), 'warrior');
  Object.assign(player, { x: 512.5, y: 516 });
  for (let i = 0; i < 100; i++) {
    for (let j = 0; j < 20; j++) instance.queueStep(player, { x: 0, y: 1 });
    world.tick();
  }
  expect(player.y).toBeCloseTo(517);
});

const MONSTER_HP = monsterHp(MONSTERS[Kind.drowner].hp, 1);
/** Stands still and never attacks. */
const DUMMY = { ...MONSTERS[Kind.drowner], speed: 0, detection: 0, pattern: [] };

/** A shooter facing a row of monsters to the right, at these distances. */
function shootingRange(...distances: number[]) {
  const world = new World();
  const { instance, player } = world.join(newProgress(), 'warrior');
  instance.map.tiles.fill(Tile.grass);
  Object.assign(player, { x: 10, y: 10, weapon: WEAPONS.welldigger });
  const monsters = [...instance.monsters].slice(0, distances.length);
  instance.monsters.clear();
  monsters.forEach((monster, i) => {
    const home = { x: 10 + (distances[i] ?? 0), y: 10, level: 1, kind: Kind.drowner };
    Object.assign(monster, createMonster(monster.id, home), {
      species: DUMMY,
      group: new Set([monster]),
    });
    instance.monsters.add(monster);
  });
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) world.tick();
  };
  return { world, instance, player, monsters, run, hp: () => monsters.map(({ hp }) => hp) };
}
/** What one hit with a pickaxe takes away from a monster of level 1. */
const DAMAGE = reduceDamage(
  playerDamage(WEAPONS.welldigger.damage, 0, WARRIOR.attack),
  monsterDefence(1),
);
const HIT = MONSTER_HP - DAMAGE;

test('a piercing projectile hits everything in its range once', () => {
  const { instance, player, run, hp } = shootingRange(2, 4, 6);
  instance.queueShot(player, 0);
  run(20);
  expect(hp()).toEqual([HIT, HIT, MONSTER_HP]);
  expect(instance.projectiles.size).toBe(0);
});

test('a player is told which monsters each hit hurt, and nobody else is', () => {
  const { world, instance, player, monsters, run } = shootingRange(2, 4, 6);
  const { player: other } = world.join(newProgress(), 'warrior');
  Object.assign(other, { x: 12, y: 11 });
  instance.queueShot(player, 0);
  const told: number[] = [];
  for (let i = 0; i < 20; i++) {
    run(1);
    told.push(...instance.struckBy(player));
    expect(instance.struckBy(other)).toEqual([]);
  }
  expect(told).toEqual(monsters.slice(0, 2).map(({ id }) => id));
});

test('a projectile that does not pierce stops at the nearest target', () => {
  // So close together that it reaches both in the same tick.
  const { instance, player, run, hp } = shootingRange(2.2, 2);
  player.weapon = { ...WEAPONS.welldigger, piercing: false };
  instance.queueShot(player, 0);
  run(20);
  expect(hp()).toEqual([MONSTER_HP, HIT]);
});

test('every projectile of a shot can hit', () => {
  const { instance, player, run, hp } = shootingRange(1, 4);
  player.weapon = { ...WEAPONS.welldigger, projectiles: 2, spread: 0.1, piercing: false };
  instance.queueShot(player, 0);
  run(20);
  expect(hp()).toEqual([Math.max(0, MONSTER_HP - DAMAGE - DAMAGE), MONSTER_HP]);
});

test('a faster projectile arrives sooner', () => {
  const ticksToHit = (speed: number) => {
    const { instance, player, run, hp } = shootingRange(4);
    player.weapon = { ...WEAPONS.welldigger, speed };
    instance.queueShot(player, 0);
    let ticks = 0;
    for (; hp()[0] === MONSTER_HP && ticks < 100; ticks++) run(1);
    return ticks;
  };
  expect(ticksToHit(10)).toBeLessThan(ticksToHit(5));
});

test('a projectile does not fly through a wall', () => {
  const { instance, player, run, hp } = shootingRange(3);
  instance.map.fill(Tile.tree, 11, 9);
  instance.queueShot(player, 0);
  run(20);
  expect(hp()).toEqual([MONSTER_HP]);
});

test('players cannot damage each other, and their bodies do not stop projectiles', () => {
  const { world, instance, player, run, hp } = shootingRange(3);
  const { player: other } = world.join(newProgress(), 'warrior');
  Object.assign(other, { x: 11.5, y: 10 });
  const before = structuredClone(other);
  player.weapon = { ...WEAPONS.welldigger, piercing: false };
  instance.queueShot(player, 0);
  run(20);
  // The shot went right through the other player.
  expect(hp()).toEqual([HIT]);
  const counters = { allowance: 0, charge: 0, untilTreasurer: 0, calm: 0 };
  expect({ ...other, ...counters }).toEqual({ ...before, ...counters });
  const seen = instance.snapshot(other).entities.find(({ id }) => id === other.id);
  expect(seen?.health).toBe(1);
});

test('a killed monster disappears and comes back at full health', () => {
  const { instance, player, monsters, run } = shootingRange(2);
  for (let shots = 0; shots < Math.ceil(MONSTER_HP / DAMAGE); shots++) {
    expect(instance.near(player)).toContain(monsters[0]);
    instance.queueShot(player, 0);
    run(TICKS_PER_SECOND);
  }
  expect(instance.near(player)).toEqual([player]);
  run(RESPAWN_TICKS);
  expect([...instance.monsters]).toMatchObject([{ home: { x: 12, y: 10 }, health: 1 }]);
});

test('other players’ projectiles are not sent until the player asks for them', () => {
  const { world, instance, player, run } = shootingRange();
  const { player: other } = world.join(newProgress(), 'warrior');
  Object.assign(other, { x: 12, y: 10 });
  instance.queueShot(player, 0);
  run(1);
  expect(instance.projectiles.size).toBe(1);
  expect(instance.firedNear(other)).toEqual([]);

  player.showsProjectiles = true;
  other.showsProjectiles = true;
  expect(instance.firedNear(other)).toMatchObject([{ t: 'fired', shot: { x: 10, angle: 0 } }]);
  // The client already draws its own.
  expect(instance.firedNear(player)).toEqual([]);
  Object.assign(other, { x: 50, y: 50 });
  expect(instance.firedNear(other)).toEqual([]);

  Object.assign(other, { x: 12, y: 10 });
  run(1);
  expect(instance.firedNear(other)).toEqual([]);
});

test('a client that sends more shots than time allows does not shoot faster', () => {
  const { instance, player, run } = shootingRange();
  player.showsProjectiles = true;
  const watcher = { ...player };
  let fired = 0;
  const seconds = 20;
  const rate = fireRate(WEAPONS.welldigger.rate, WARRIOR.dexterity);
  for (let i = 0; i < seconds * TICKS_PER_SECOND; i++) {
    for (let j = 0; j < 10; j++) instance.queueShot(player, 0);
    run(1);
    fired += instance.firedNear(watcher).length;
  }
  expect(fired).toBeGreaterThanOrEqual(Math.floor(seconds * rate));
  expect(fired).toBeLessThanOrEqual(Math.ceil(seconds * rate) + 1);
});

test('a shot starts where the steps sent before it lead', () => {
  const { instance, player, run } = shootingRange();
  const watcher = { ...player, showsProjectiles: true };
  for (let i = 0; i < 2; i++) instance.queueStep(player, right);
  instance.queueShot(player, 0);
  instance.queueStep(player, right);
  run(1);
  expect(instance.firedNear(watcher)).toEqual([]);
  run(1);
  const [fired] = instance.firedNear(watcher);
  expect(fired?.shot.x).toBeCloseTo(10 + 2 * STEP);
});
