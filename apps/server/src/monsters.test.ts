import {
  isInSight,
  Kind,
  monsterHp,
  MONSTERS,
  newProgress,
  TICKS_PER_SECOND,
  Tile,
  TileMap,
  WINDUP,
  type Species,
  type Vector,
} from '@damn/shared';
import { expect, test } from 'vitest';
import {
  HEALING,
  HEALING_DELAY,
  hold,
  provoke,
  RESPAWN_TICKS,
  WANDER_RADIUS,
  type Monster,
  type Spawn,
} from './monsters.js';
import { isClear, nextWaypoint } from './route.js';
import { Instance, VIEW, World, type Player } from './world.js';

const DROWNER = MONSTERS[Kind.drowner];
const DROWNER_HP = monsterHp(DROWNER.hp, 1);
const DROPLET_RANGE = Math.max(...DROWNER.pattern.map(({ range }) => range));
const HOME = { x: 50, y: 50, level: 1, kind: Kind.drowner };

/** One monster on an open map, or on this one, and players who stand where they are put. */
function arena(changes: Partial<Species> = {}, map = new TileMap(100, 100)) {
  let id = 0;
  const instance = new Instance(() => ++id, map, [HOME]);
  const [monster] = instance.monsters as unknown as Iterable<Monster>;
  if (!monster) throw new Error('No monster');
  monster.species = { ...DROWNER, ...changes };
  const addPlayer = (dx: number, dy = 0) => {
    const { player } = new World().join(newProgress(), 'warrior');
    Object.assign(player, { id: ++id, x: HOME.x + dx, y: HOME.y + dy });
    instance.players.add(player);
    return player;
  };
  /** Runs until the condition holds and returns the time it took in seconds. */
  const until = (condition: () => boolean, seconds = 30) => {
    for (let tick = 0; tick <= seconds * TICKS_PER_SECOND; tick++) {
      if (condition()) return tick / TICKS_PER_SECOND;
      instance.tick();
    }
    throw new Error(`Still ${monster.state} after ${seconds} s`);
  };
  const run = (seconds: number, eachTick = () => {}) => {
    for (let i = 0; i < seconds * TICKS_PER_SECOND; i++) {
      instance.tick();
      eachTick();
    }
  };
  return { instance, monster, addPlayer, until, run };
}
const distance = (a: Vector, b: Vector) => Math.hypot(a.x - b.x, a.y - b.y);

test('an idle monster wanders, but stays near its spawn point', () => {
  const { monster, addPlayer, run } = arena();
  // Too far away to be noticed, but without anyone around it would stand still.
  addPlayer(15);
  let farthest = 0;
  run(120, () => (farthest = Math.max(farthest, distance(monster, HOME))));
  expect(monster.state).toBe('idle');
  expect(farthest).toBeGreaterThan(0.5);
  expect(farthest).toBeLessThanOrEqual(WANDER_RADIUS + 0.01);
});

test('a monster without anyone around stands still until someone comes', () => {
  const { monster, addPlayer, run } = arena();
  run(30);
  expect(monster).toMatchObject({ x: HOME.x, y: HOME.y });
  addPlayer(VIEW.x);
  run(30);
  expect(distance(monster, HOME)).toBeGreaterThan(0);
});

test('chases a player who enters its range, and only then', () => {
  const { instance, monster, addPlayer } = arena();
  const player = addPlayer(DROWNER.detection + 0.1);
  instance.tick();
  expect(monster.state).toBe('idle');
  player.x -= 0.2;
  instance.tick();
  expect(monster.state).toBe('chase');
  expect(monster.x).toBeGreaterThan(HOME.x);
});

test('a player who runs away escapes, and the monster goes home', () => {
  // Slow, so that the player gets away before the monster strays too far from home.
  const { instance, monster, addPlayer, until } = arena({ speed: 2 });
  const player = addPlayer(5);
  until(() => monster.state === 'fight');
  monster.hp = 10;
  until(() => {
    instance.queueStep(player, { x: 1, y: 0 });
    return monster.state === 'return';
  });
  expect(distance(monster, player)).toBeGreaterThan(DROWNER.giveUp);
  until(() => monster.state === 'idle');
  expect(distance(monster, HOME)).toBeLessThan(0.1);
  expect(monster.hp).toBeLessThan(DROWNER_HP / 2);
});

test('heals slowly after a fight, also with nobody around, and keeps its wounds in the next one', () => {
  const { instance, monster, addPlayer, until, run } = arena({ pattern: [] });
  const player = addPlayer(5);
  until(() => monster.state === 'fight');
  monster.hp = 10;
  provoke(monster, player);
  run(HEALING_DELAY + 5);
  // Not while it fights.
  expect(monster.hp).toBe(10);

  provoke(monster, player);
  instance.players.delete(player);
  run(HEALING_DELAY - 0.1);
  expect(monster.hp).toBe(10);
  run(10.1);
  const healed = 10 + 10 * HEALING * DROWNER_HP;
  expect(monster.hp).toBeCloseTo(healed, 0);
  expect(monster.health).toBeCloseTo(monster.hp / DROWNER_HP);

  Object.assign(player, { x: monster.x + 3, y: monster.y });
  instance.players.add(player);
  run(5);
  expect(monster.state).toBe('fight');
  expect(monster.hp).toBeCloseTo(healed, 0);
  instance.players.delete(player);
  run(1 / HEALING);
  expect(monster).toMatchObject({ hp: DROWNER_HP, health: 1 });
});

test('hit on its way home, it fights back unless it is too far away', () => {
  for (const [away, state] of [
    [DROWNER.leash - 1, 'return'],
    [DROWNER.leash / 2 - 1, 'chase'],
  ] as const) {
    const { monster, addPlayer } = arena();
    const player = addPlayer(away + 5);
    Object.assign(monster, { x: HOME.x + away, state: 'return' });
    provoke(monster, player);
    expect(monster.state).toBe(state);
  }
});

/** Sends a monster home from the end of its leash and counts its shots, with a player next to it. */
function chaseHome(changes: Partial<Species>, dy: number, map?: TileMap) {
  const { instance, monster, addPlayer, run } = arena(changes, map);
  Object.assign(monster, { x: HOME.x + DROWNER.leash, state: 'return' });
  const player = addPlayer(DROWNER.leash, dy);
  let shots = 0;
  run(2, () => {
    shots += instance.firedNear(player).length;
    Object.assign(player, { x: monster.x, hp: 1e6 });
  });
  return { monster, shots };
}

test('on its way home it keeps shooting at a player in range without stopping', () => {
  const { monster, shots } = chaseHome({}, 4);
  expect(shots).toBeGreaterThan(1);
  expect(monster.state).toBe('return');
  // As far as it gets in this time without shooting.
  expect(monster.x).toBeCloseTo(HOME.x + DROWNER.leash - 2 * DROWNER.speed, 1);
});

test('on its way home it does not shoot beyond its range or at a wall', () => {
  expect(chaseHome({}, DROPLET_RANGE + 0.5).shots).toBe(0);
  const map = new TileMap(100, 100);
  map.fill(Tile.tree, 40, 52, 40, 1);
  expect(chaseHome({}, 4, map).shots).toBe(0);
});

test('on its way home it does not charge, but goes on with its other attacks', () => {
  const [shot] = DROWNER.pattern;
  if (!shot) throw new Error('No attack');
  const { monster, shots } = chaseHome({ pattern: [{ ...shot, charge: 18 }, shot] }, 4);
  expect(monster.charge).toBeNull();
  expect(shots).toBeGreaterThan(1);
});

/** A leader with two minions, and a loner of the same kind next to them. */
function pack() {
  let id = 0;
  const homes = [
    { ...HOME, kind: Kind['great-wolf'], group: 1 },
    { ...HOME, kind: Kind['lesser-wolf'], group: 1, x: HOME.x - 2 },
    { ...HOME, kind: Kind['lesser-wolf'], group: 1, y: HOME.y - 2 },
    { ...HOME, kind: Kind['lesser-wolf'], y: HOME.y + 2 },
  ];
  const instance = new Instance(() => ++id, new TileMap(100, 100), homes);
  const [leader, ...others] = [...instance.monsters] as [Monster, Monster, Monster, Monster];
  const { player } = new World().join(newProgress(), 'warrior');
  Object.assign(player, { id: ++id, x: HOME.x + 12, y: HOME.y });
  instance.players.add(player);
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * TICKS_PER_SECOND; i++) instance.tick();
  };
  return { instance, leader, first: others[0], second: others[1], loner: others[2], player, run };
}

test('a group goes after whoever hits one of it', () => {
  const { leader, first, second, loner, player } = pack();
  provoke(first, player);
  for (const monster of [leader, first, second])
    expect(monster).toMatchObject({ state: 'chase', target: player });
  expect(loner.state).toBe('idle');
});

test('a group that fights does not stand on one spot', () => {
  const { instance, leader, first, second, player, run } = pack();
  const members = [leader, first, second];
  for (const monster of members) {
    monster.species = { ...monster.species, pattern: MONSTERS[Kind.wolf].pattern };
    Object.assign(monster, { x: HOME.x, y: HOME.y });
  }
  Object.assign(player, { x: HOME.x + 2 });
  for (const monster of members) provoke(monster, player);
  // Nobody dies meanwhile.
  for (let i = 0; i < 5; i++) {
    player.hp = 1e6;
    run(1);
  }
  expect(instance.monsters.size).toBe(4);
  for (const monster of members)
    for (const mate of members)
      if (mate !== monster) expect(distance(monster, mate)).toBeGreaterThan(0.5);
});

test('a killed member of a group comes back only when the fight is over', () => {
  const { instance, leader, first, player, run } = pack();
  leader.species = { ...leader.species, speed: 0, pattern: MONSTERS[Kind['great-wolf']].pattern };
  first.hp = 1;
  Object.assign(player, { x: first.x - 1.5, y: first.y });
  instance.queueShot(player, 0);
  run(0.5);
  expect(instance.monsters).not.toContain(first);
  expect(leader.group.size).toBe(2);

  // As if the fight went on.
  const respawn = RESPAWN_TICKS / TICKS_PER_SECOND;
  for (let i = 0; i < respawn; i++) {
    Object.assign(leader, { state: 'fight', target: player });
    Object.assign(player, { x: leader.x + 5, y: leader.y, hp: 1e6 });
    run(1);
  }
  expect(leader.group.size).toBe(2);
  instance.players.delete(player);
  run(respawn + 1);
  expect(leader.group.size).toBe(3);
  expect(instance.monsters.size).toBe(4);
});

test('does not flicker between states between the two ranges', () => {
  const { monster, addPlayer, run } = arena({ speed: 0 });
  const player = addPlayer(DROWNER.detection - 0.1);
  run(1);
  const states = new Set<string>();
  for (let i = 0; i < 10; i++) {
    player.x = HOME.x + DROWNER.detection + (i % 2 ? 1 : -1);
    run(0.2, () => states.add(monster.state));
  }
  expect([...states]).toEqual(['chase']);
});

test('turns back when it strays too far, however close the player is', () => {
  const { instance, monster, addPlayer, until, run } = arena();
  const player = addPlayer(5);
  until(() => {
    // Teases it by staying just ahead.
    player.x = Math.max(player.x, monster.x + 6);
    return monster.state === 'return';
  });
  expect(distance(monster, HOME)).toBeLessThan(DROWNER.leash + 1);
  run(1, () => (player.x = monster.x + 1));
  expect(monster.state).toBe('return');
  instance.players.delete(player);
  until(() => monster.state === 'idle');
});

test('forgets a player who left the game and takes the next one in range', () => {
  const { instance, monster, addPlayer, run } = arena();
  const first = addPlayer(5);
  const second = addPlayer(6);
  run(0.1);
  expect(monster.target).toBe(first);
  instance.players.delete(first);
  run(0.1);
  expect(monster.target).toBe(second);
  instance.players.delete(second);
  run(0.1);
  expect(monster.state).toBe('return');
});

test('goes after a player who shoots it from beyond its detection range', () => {
  const { instance, monster, addPlayer, until } = arena({ detection: 2 });
  const player = addPlayer(4);
  monster.rest = Infinity;
  instance.queueShot(player, Math.PI);
  until(() => monster.state !== 'idle', 2);
  expect(monster.target).toBe(player);
});

test('keeps its distance in a fight', () => {
  for (const start of [0, 1, 7]) {
    const { monster, addPlayer, run } = arena();
    const player = addPlayer(start);
    run(4);
    expect(monster.state).toBe('fight');
    expect(distance(monster, player)).toBeGreaterThan(DROWNER.distance - 1.5);
    expect(distance(monster, player)).toBeLessThan(DROWNER.distance + 1.5);
  }
});

test('backs away slower than it chases, so that nobody has to run after it', () => {
  const { monster, addPlayer, run } = arena({ pattern: [] });
  addPlayer(1);
  run(0.2);
  const before = { x: monster.x, y: monster.y };
  run(0.5);
  expect(monster.x).toBeLessThan(before.x);
  expect(distance(monster, before)).toBeLessThan((DROWNER.speed / 2) * 0.5);
});

test('attacks in the order and at the pace of its pattern, towards the player', () => {
  const { instance, monster, addPlayer, run } = arena({ speed: 0 });
  const player = addPlayer(0, 4);
  const attacks: { time: number; projectiles: number }[] = [];
  let time = 0;
  run(8, () => {
    time += 1 / TICKS_PER_SECOND;
    const fired = instance.firedNear(player);
    if (fired.length === 0) return;
    attacks.push({ time, projectiles: fired.length });
    const { shooter, shot } = fired[Math.floor(fired.length / 2)] ?? {};
    expect(shooter).toBe(monster.id);
    expect(shot).toMatchObject({ hostile: true, angle: Math.PI / 2 });
  });
  const { pattern } = DROWNER;
  expect(attacks.length).toBeGreaterThan(pattern.length);
  // The first one comes with a warning.
  expect(attacks[0]?.time).toBeGreaterThanOrEqual(0.3);
  attacks.forEach(({ time, projectiles }, i) => {
    const attack = pattern[i % pattern.length];
    expect(projectiles).toBe(attack?.projectiles);
    const next = attacks[i + 1];
    // Whole ticks only.
    const pause = Math.round((attack?.pause ?? NaN) * TICKS_PER_SECOND) / TICKS_PER_SECOND;
    if (next) expect(next.time - time).toBeCloseTo(pause);
  });
});

/** When the monster warned, was stopped and attacked, in ticks. */
function warnings(changes: Partial<Species>, seconds = 6, eachTick?: (monster: Monster) => void) {
  const { instance, monster, addPlayer, run } = arena({ speed: 0, ...changes });
  const player = addPlayer(2);
  const started: number[] = [];
  const stopped: number[] = [];
  const attacks: number[] = [];
  let tick = 0;
  run(seconds, () => {
    tick++;
    Object.assign(player, { hp: 1e6 });
    const windup = instance.windupsNear(player);
    if (windup?.started.includes(monster.id)) started.push(tick);
    if (windup?.stopped.includes(monster.id)) stopped.push(tick);
    if (instance.firedNear(player).length > 0) attacks.push(tick);
    eachTick?.(monster);
  });
  return { started, stopped, attacks };
}

test.each([
  [2, WINDUP.close],
  [6, WINDUP.far],
])('a monster that fights from %s tiles away warns for %s s before every attack', (away, time) => {
  const [shot] = DROWNER.pattern;
  if (!shot) throw new Error('No attack');
  const { started, stopped, attacks } = warnings({ distance: away, pattern: [shot] });
  expect(attacks.length).toBeGreaterThan(3);
  attacks.forEach((attack, i) =>
    expect(attack - (started[i] ?? NaN)).toBe(Math.round(time * TICKS_PER_SECOND)),
  );
  expect(stopped).toEqual([]);
});

test('attacks in quick succession share a warning, and a boss gives none', () => {
  const [shot] = DROWNER.pattern;
  if (!shot) throw new Error('No attack');
  const pattern = [
    { ...shot, pause: 0.15 },
    { ...shot, pause: 1 },
  ];
  const { started, attacks } = warnings({ pattern });
  expect(attacks.length).toBeGreaterThan(5);
  const ended = started.filter((tick) => tick < (attacks.at(-1) ?? 0));
  expect(ended).toHaveLength(Math.ceil(attacks.length / 2));
  expect(warnings({ pattern, rank: 'boss' }).started).toEqual([]);
});

test('whoever stuns a monster during its warning stops the attack, and it has to warn again', () => {
  let held = false;
  const { started, stopped, attacks } = warnings({ distance: 2 }, 6, (monster) => {
    if (!held && monster.isWindingUp) held = hold(monster, TICKS_PER_SECOND);
  });
  const [first = NaN, second = NaN] = started;
  expect(stopped).toEqual([first + 1]);
  expect(attacks[0]).toBe(second + Math.round(WINDUP.close * TICKS_PER_SECOND));
  expect(second - first).toBeGreaterThanOrEqual(TICKS_PER_SECOND);
});

/** The angles at which a monster shoots at a player who walks to the right, straight below it. */
function aims(changes: Partial<Spawn>, isWalking = true) {
  const [shot] = DROWNER.pattern;
  if (!shot) throw new Error('No attack');
  const { instance, monster, addPlayer, run } = arena({ speed: 0, pattern: [shot], leash: 99 });
  monster.level = 20;
  monster.home = { ...monster.home, ...changes };
  if (changes.isBoss) monster.species = { ...monster.species, rank: 'boss' };
  const player = addPlayer(0, 4);
  const ahead: number[] = [];
  run(6, () => {
    Object.assign(player, { hp: 1e6 });
    for (const { shot } of instance.firedNear(player))
      ahead.push(Math.atan2(player.y - monster.y, player.x - monster.x) - shot.angle);
    if (!isWalking) return;
    // Always below the monster, so that only the walking matters.
    instance.queueStep(player, { x: 1, y: 0 });
    monster.x = player.x;
  });
  return ahead;
}

test('in the harder dungeons every other shot goes to where the player will be', () => {
  const ahead = aims({ isInDungeon: true });
  expect(ahead.length).toBeGreaterThan(5);
  const leads = ahead.map((angle) => angle > 0.3);
  expect(leads).toEqual(leads.map((_, i) => (i % 2 === 0) === leads[0]));
  for (const angle of aims({ isInDungeon: true }, false)) expect(angle).toBeCloseTo(0);
  for (const place of [
    {},
    { isInDungeon: true, isHelper: true },
    { isInDungeon: true, isBoss: true },
  ])
    for (const angle of aims(place)) expect(Math.abs(angle)).toBeLessThan(0.15);
});

test('projectiles of a monster stop at a player and fly through other monsters', () => {
  const { instance, monster, addPlayer, run } = arena({ speed: 0 });
  const player = addPlayer(4);
  const other: Monster = { ...monster, id: 999, x: HOME.x + 2, home: { ...HOME, x: HOME.x + 2 } };
  other.species = { ...DROWNER, speed: 0, detection: 0, pattern: [] };
  instance.monsters.add(other);
  let farthest = 0;
  run(5, () => {
    for (const { flight, age } of instance.projectiles)
      if (flight.shot.angle === 0)
        farthest = Math.max(farthest, flight.at(flight.distanceAfter(age / TICKS_PER_SECOND)).x);
  });
  expect(other.hp).toBe(DROWNER_HP);
  expect(player.health).toBe(1);
  expect(farthest).toBeGreaterThan(other.x + 1);
  expect(farthest).toBeLessThan(player.x + 0.1);
});

test('does not shoot at a wall, but walks around it', () => {
  const map = new TileMap(100, 100);
  map.fill(Tile.tree, 52, 45, 1, 10);
  const { instance, monster, addPlayer, until } = arena({}, map);
  const player = addPlayer(5);
  until(() => {
    if (instance.firedNear(player).length > 0) expect(monster.state).toBe('fight');
    return monster.state === 'fight';
  }, 5);
  expect(isInSight(map, monster, player)).toBe(true);
});

test('finds the way out of a dead end and back home', () => {
  const map = new TileMap(100, 100);
  // A room around the monster, open only on the side away from the player.
  map.fill(Tile.tree, 46, 46, 9, 9);
  map.fill(Tile.grass, 47, 47, 7, 7);
  map.fill(Tile.grass, 46, 50);
  const { instance, monster, addPlayer, until } = arena({}, map);
  const player = addPlayer(7);
  until(() => monster.state === 'fight', 10);
  instance.players.delete(player);
  until(() => monster.state === 'idle', 10);
  expect(distance(monster, HOME)).toBeLessThan(0.1);
});

test('without a way back it appears at home', () => {
  const map = new TileMap(100, 100);
  const { instance, monster, addPlayer, until } = arena({}, map);
  const player = addPlayer(7);
  until(() => monster.x > HOME.x + 2);
  map.fill(Tile.tree, 47, 40, 1, 20);
  map.fill(Tile.tree, 51, 40, 1, 20);
  map.fill(Tile.tree, 47, 40, 5);
  map.fill(Tile.tree, 47, 59, 5);
  instance.players.delete(player);
  until(() => monster.state === 'idle', 2);
  expect(monster).toMatchObject({ x: HOME.x, y: HOME.y });
});

test('following waypoints leads through any maze', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let ways = 0;
  for (let round = 0; round < 60; round++) {
    const map = new TileMap(24, 24);
    for (let i = 0; i < 150; i++)
      map.fill(Tile.tree, Math.floor(random() * 24), Math.floor(random() * 24));
    map.fill(Tile.grass, 1, 1, 2, 2);
    map.fill(Tile.grass, 21, 21, 2, 2);
    const { instance, monster } = arena({}, map);
    const goal = { x: 22 + random() * 0.6, y: 22 + random() * 0.6, level: 1, kind: Kind.drowner };
    // Not aligned with the tiles, as after a chase.
    Object.assign(monster, { x: 1.4 + random(), y: 1.5 + random(), home: goal, state: 'return' });
    if (!nextWaypoint(map, monster, goal)) continue;
    ways++;
    for (let i = 0; i < 30 * TICKS_PER_SECOND && monster.state === 'return'; i++) {
      const before = { x: monster.x, y: monster.y };
      instance.tick();
      // Walked there instead of appearing.
      expect(distance(before, monster)).toBeLessThan((DROWNER.speed * 1.01) / TICKS_PER_SECOND);
    }
    expect(monster.state).toBe('idle');
  }
  expect(ways).toBeGreaterThan(10);
});

test('a straight way must fit the whole body', () => {
  const map = new TileMap(10, 10);
  map.fill(Tile.tree, 5, 5);
  expect(isClear(map, { x: 2, y: 4.9 }, { x: 8, y: 4.9 })).toBe(true);
  expect(isClear(map, { x: 2, y: 5.1 }, { x: 8, y: 5.1 })).toBe(false);
});

test('monsters leave alone a player who has just joined', () => {
  const world = new World();
  const { instance, player }: { instance: Instance; player: Player } = world.join(
    newProgress(),
    'warrior',
  );
  for (let i = 0; i < 60 * TICKS_PER_SECOND; i++) world.tick();
  expect(instance.firedNear(player)).toEqual([]);
  for (const { state } of instance.monsters) expect(state).toBe('idle');
});

test('a hurt monster changes its way of fighting and goes back to the first one at full HP', () => {
  const aimed = DROWNER.pattern.slice(0, 1);
  const fixed = aimed.map((attack) => ({ ...attack, fixed: true, turn: 1, pause: 1 }));
  const { instance, monster, addPlayer, until, run } = arena({
    pattern: aimed,
    phases: [{ below: 0.5, pattern: fixed, stands: true }],
  });
  const player = addPlayer(4);
  const angles = () => [...instance.projectiles].map(({ flight }) => flight.shot.angle);
  until(() => instance.projectiles.size > 0);
  expect(angles()[0]).toBeCloseTo(0);

  monster.hp = monster.maxHp / 2;
  instance.projectiles.clear();
  // It gathers itself first.
  expect(until(() => instance.projectiles.size > 0)).toBeGreaterThan(1);
  expect(angles()).toEqual([1]);
  // Does not step back from someone who comes too close.
  Object.assign(player, { x: monster.x + 1, y: monster.y, hp: 1e6 });
  const { x, y } = monster;
  run(2);
  expect(monster).toMatchObject({ x, y, phase: 0 });

  // Only near enough to keep it awake.
  player.x = HOME.x + 20;
  until(() => monster.hp === monster.maxHp, 60);
  instance.tick();
  expect(monster.phase).toBe(-1);
});
