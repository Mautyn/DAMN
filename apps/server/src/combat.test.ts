import {
  Kind,
  MONSTERS,
  monsterDamage,
  monsterHp,
  newProgress,
  reduceDamage,
  statsOf,
  TICKS_PER_SECOND,
  TileMap,
  xpToNext,
  type ClassId,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { heal, shotsPerTick } from './combat.js';
import type { Monster } from './monsters.js';
import { startTeleport } from './travel.js';
import { Instance, RESPAWN_TICKS, World } from './world.js';

const HOME = { x: 50, y: 20, level: 1, kind: Kind.drowner };

/** A monster of this level that stands still and never attacks, far from the starting point. */
function arena(level = 1) {
  let id = 0;
  const instance = new Instance(() => ++id, new TileMap(100, 100), [{ ...HOME, level }]);
  const [monster] = instance.monsters as unknown as Iterable<Monster>;
  if (!monster) throw new Error('No monster');
  monster.species = { ...monster.species, speed: 0, detection: 0, pattern: [] };
  const addPlayer = (classId: ClassId = 'warrior', playerLevel = 1) => {
    const { player } = new World().join({ ...newProgress(), level: playerLevel }, classId);
    Object.assign(player, { id: ++id, x: HOME.x - 2, y: HOME.y });
    instance.players.add(player);
    return player;
  };
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) instance.tick();
  };
  return { instance, monster, addPlayer, run };
}
type Arena = ReturnType<typeof arena>;
type Player = ReturnType<Arena['addPlayer']>;

/** Puts one shot of the monster right in front of a player. */
function shootAt({ instance, monster, run }: Arena, player: Player) {
  monster.x = player.x - 1;
  monster.y = player.y;
  const [attack] = MONSTERS[Kind.drowner].pattern;
  if (!attack) throw new Error('No attack');
  monster.species = { ...monster.species, pattern: [attack], detection: 8 };
  monster.target = player;
  monster.state = 'fight';
  monster.wait = 0;
  run(1);
  monster.species = { ...monster.species, pattern: [], detection: 0 };
  run(TICKS_PER_SECOND);
  expect(instance.projectiles.size).toBe(0);
}

test('a monster is as strong as its level, also after it comes back', () => {
  const { instance, monster, addPlayer, run } = arena(10);
  expect(monster).toMatchObject({ level: 10, hp: monsterHp(70, 10), maxHp: monsterHp(70, 10) });
  const player = addPlayer();
  monster.hp = 1;
  instance.queueShot(player, 0);
  run(TICKS_PER_SECOND);
  expect(instance.monsters.size).toBe(0);
  run(RESPAWN_TICKS);
  expect([...instance.monsters]).toMatchObject([{ level: 10, hp: monsterHp(70, 10) }]);
});

test('a hit takes HP from a player by class, level and defence, and it slowly comes back', () => {
  for (const [classId, level, monsterLevel] of [
    ['mage', 1, 1],
    ['welldigger', 1, 1],
    ['warrior', 12, 14],
  ] as const) {
    const fight = arena(monsterLevel);
    const player = fight.addPlayer(classId, level);
    const { hp, defence } = statsOf(classId, level);
    expect(player.hp).toBe(hp);
    shootAt(fight, player);
    const lost = reduceDamage(monsterDamage(12, monsterLevel), defence);
    // It regains a little in the meantime.
    expect(player.hp).toBeGreaterThanOrEqual(hp - lost);
    expect(player.hp).toBeLessThan(hp - lost + hp * 0.02);
    expect(player.hp).toBeLessThan(hp);

    const { hp: before } = player;
    fight.run(TICKS_PER_SECOND);
    expect(player.hp).toBeCloseTo(Math.min(hp, before + hp * 0.01));
    fight.run(100 * TICKS_PER_SECOND);
    expect(player.hp).toBe(hp);
  }
});

test('the player learns the own HP and nobody else does', () => {
  const { instance, addPlayer } = arena();
  const player = addPlayer('mage');
  const other = addPlayer();
  player.hp = 12.3;
  expect(instance.snapshot(player)).toMatchObject({ level: 1, xp: 0, hp: 13, maxHp: 90 });
  const seen = instance.snapshot(other).entities.find(({ id }) => id === player.id);
  expect(seen?.health).toBe(1);
  heal(player);
  expect(instance.snapshot(player).hp).toBe(90);
});

test('a dead player comes back at the starting point with full HP and progress', () => {
  const fight = arena();
  const { instance, monster, run } = fight;
  const player = fight.addPlayer();
  player.progress.xp = 50;
  player.hp = 1;
  shootAt(fight, player);
  expect(Math.abs(player.x - 50)).toBeLessThanOrEqual(1);
  expect(Math.abs(player.y - 50)).toBeLessThanOrEqual(1);
  expect(player.hp).toBe(150);
  expect(player.progress).toEqual({ ...newProgress(), xp: 50 });
  run(1);
  expect(monster.target).toBeNull();
  expect(instance.players).toContain(player);
});

test('steps and shots sent before death are dropped, but acknowledged', () => {
  const { instance, monster, addPlayer, run } = arena();
  const player = addPlayer();
  player.hp = 0.001;
  const [attack] = MONSTERS[Kind.drowner].pattern;
  if (!attack) throw new Error('No attack');
  monster.species = { ...monster.species, pattern: [attack], detection: 8 };
  monster.x = player.x - 1;
  Object.assign(monster, { target: player, state: 'fight', wait: 0 });
  const { x } = player;
  let sent = 0;
  for (let i = 0; i < TICKS_PER_SECOND && player.x === x; i++) {
    // Steps on the spot, so that only death moves the player.
    if (player.queue.length === 0)
      for (let j = 0; j < 4; j++, sent++) instance.queueStep(player, { x: 0, y: 0 });
    run(1);
  }
  expect(player.x).not.toBe(x);
  expect(player.queue).toEqual([]);
  expect(player.steps).toBe(sent);
});

test('death stops the teleport to town', () => {
  const fight = arena();
  const player = fight.addPlayer();
  startTeleport(fight.instance, player);
  player.hp = 1;
  shootAt(fight, player);
  expect(player.hp).toBe(150);
  expect(player.teleport).toBeNull();
});

test('everyone who hurt a monster gets the full XP, and nobody else does', () => {
  const { instance, monster, addPlayer, run } = arena(3);
  const [first, second, watcher, gone] = [addPlayer(), addPlayer(), addPlayer(), addPlayer()];
  for (const player of [first, second, gone]) instance.queueShot(player, 0);
  monster.hp = monster.maxHp = 1000;
  run(TICKS_PER_SECOND);
  instance.players.delete(gone);
  monster.hp = 1;
  instance.queueShot(first, 0);
  run(TICKS_PER_SECOND);
  expect(instance.monsters.size).toBe(0);
  expect([first, second, watcher, gone].map(({ progress }) => progress.xp)).toEqual([25, 25, 0, 0]);
  expect(first.mustSave).toBe(false);
});

test('a monster that went home at full health forgets who hurt it', () => {
  const { instance, monster, addPlayer, run } = arena();
  const [first, second] = [addPlayer(), addPlayer()];
  instance.queueShot(first, 0);
  run(TICKS_PER_SECOND);
  expect(monster.attackers).toContain(first);
  monster.target = null;
  monster.state = 'return';
  run(1);
  monster.hp = 1;
  instance.queueShot(second, 0);
  run(TICKS_PER_SECOND);
  expect([first, second].map(({ progress }) => progress.xp)).toEqual([0, 15]);
});

test('a far too weak monster gives little XP', () => {
  const { instance, monster, addPlayer, run } = arena(1);
  const player = addPlayer('archer', 15);
  monster.hp = 1;
  instance.queueShot(player, 0);
  run(TICKS_PER_SECOND);
  expect(player.progress.xp).toBe(2);
});

test('a new level heals, raises the stats and is saved at once', () => {
  const { instance, monster, addPlayer, run } = arena();
  const player = addPlayer();
  player.progress.xp = xpToNext(1) - 1;
  player.hp = 5;
  monster.hp = 1;
  instance.queueShot(player, 0);
  run(TICKS_PER_SECOND);
  expect(player.progress).toMatchObject({ level: 2, xp: 14 });
  expect(player.hp).toBe(statsOf('warrior', 2).hp);
  expect(player.mustSave).toBe(true);
  expect(instance.snapshot(player)).toMatchObject({ level: 2, xp: 14, hp: 172, maxHp: 172 });
});

test('a higher level walks and shoots faster', () => {
  const paceAt = (level: number) => {
    const { instance, addPlayer, run } = arena();
    const player = addPlayer('shade', level);
    const { x } = player;
    instance.queueStep(player, { x: -1, y: 0 });
    run(1);
    return { distance: x - player.x, shots: shotsPerTick(player) };
  };
  expect(paceAt(1).distance).toBeCloseTo(6.8 / TICKS_PER_SECOND);
  expect(paceAt(20).distance).toBeCloseTo(7.4 / TICKS_PER_SECOND);
  expect(paceAt(20).shots).toBeGreaterThan(paceAt(1).shots);
});
