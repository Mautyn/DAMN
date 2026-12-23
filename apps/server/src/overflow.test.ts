import {
  Flight,
  Kind,
  Location,
  MONSTERS,
  newProgress,
  OverflowStage,
  Tile,
  TileMap,
  ZONES,
  type Shot,
  type Vector,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { createMonster, type Monster } from './monsters.js';
import {
  CHEST_TICKS,
  DRY_TICKS,
  PAUSE_TICKS,
  RUMBLE_TICKS,
  WAVE_TICKS,
  WAVES,
  type Overflows,
} from './overflow.js';
import { Instance, World, type Player } from './world.js';

const SIZE = 300;
const TILE = { x: 215, y: 150 };
/** Next to the well, on the level of the monsters there. */
const BESIDE = { x: 223.5, y: 150.5 };

const SHOT: Shot = {
  look: 0,
  motion: 0,
  mirrored: false,
  x: 100,
  y: 100,
  angle: 0,
  speed: 0.1,
  range: 6,
  piercing: false,
  hostile: true,
};

let lastId = 1_000_000;
/** A bare copy of the Outlands with players who cannot die. */
function setUp(players = 1, at: Vector = BESIDE) {
  const map = new TileMap(SIZE, SIZE);
  const before = map.tiles.slice();
  const instance = new Instance(() => ++lastId, map, []);
  const overflows = instance.allowOverflows();
  const team = Array.from({ length: players }, () => {
    const { player } = new World(Location.town).join({ ...newProgress(), level: 3 }, 'warrior');
    instance.enter(player, at);
    return player;
  });
  return { instance, overflows, map, before, team, player: team[0] as Player };
}

function run(instance: Instance, ticks: number) {
  for (let i = 0; i < ticks; i++) {
    for (const player of instance.players) player.hp = 1e6;
    instance.tick();
  }
}

/** Kills a monster with one shot of this player. */
function kill(instance: Instance, player: Player, monster: Monster) {
  monster.hp = 0.001;
  monster.attackers.add(player);
  for (let i = 0; i < 200 && instance.monsters.has(monster); i++) {
    Object.assign(player, { x: monster.x, y: monster.y, charge: 1, shots: [] });
    instance.queueShot(player, 0);
    run(instance, 1);
  }
  expect(instance.monsters.has(monster)).toBe(false);
}
const killAll = (instance: Instance, player: Player) => {
  for (const monster of [...instance.monsters]) kill(instance, player, monster);
};
const stageOf = (overflows: Overflows) => overflows.near(TILE)?.stage;

/** Goes on until the miniboss is there. */
function reachBoss(instance: Instance, overflows: Overflows, player: Player) {
  overflows.open(TILE);
  run(instance, RUMBLE_TICKS);
  for (const next of [OverflowStage.second, OverflowStage.third, OverflowStage.boss]) {
    killAll(instance, player);
    run(instance, PAUSE_TICKS);
    expect(stageOf(overflows)).toBe(next);
  }
  const [keeper] = [...instance.monsters];
  expect(keeper?.kind).toBe(Kind.studnik);
  return keeper as Monster;
}

test('three waves and a miniboss come out, and then there is a chest', () => {
  const { instance, overflows, map, before, player } = setUp();
  const keeper = reachBoss(instance, overflows, player);
  expect(map.at(TILE.x, TILE.y + 1)).toBe(Tile.overflowingWell);
  expect(instance.openChests).toEqual([]);
  player.drops = [];
  kill(instance, player, keeper);
  expect(stageOf(overflows)).toBe(OverflowStage.chest);
  expect(instance.openChests).toEqual([TILE]);
  expect(map.at(TILE.x, TILE.y)).toBe(Tile.lairChest);
  expect(player.drops.some(({ item }) => item.kind === 'elixir')).toBe(true);
  // In front of the chest, where it can be reached.
  for (const { x, y } of player.drops)
    expect(map.isSolid(Math.floor(x), Math.floor(y))).toBe(false);

  run(instance, CHEST_TICKS);
  expect(overflows.near(TILE)).toBeNull();
  expect(instance.openChests).toEqual([]);
  expect(map.tiles).toEqual(before);
});

test('what the miniboss has thrown vanishes when he dies, and nothing else does', () => {
  const { instance, overflows, player } = setUp();
  const keeper = reachBoss(instance, overflows, player);
  const other = createMonster(++lastId, { ...BESIDE, kind: Kind.drowner, level: 1 }, new Set());
  // Slow, so that they still fly when he is dead.
  for (const shooter of [keeper, other]) {
    const flight = new Flight(instance.map, SHOT);
    instance.projectiles.add({ shooter, flight, damage: 1, age: 0, hit: new Set() });
  }
  const shooters = () => [...instance.projectiles].map(({ shooter }) => shooter);
  expect(shooters()).toContain(keeper);
  kill(instance, player, keeper);
  expect(shooters()).not.toContain(keeper);
  expect(shooters()).toContain(other);
  // The clients are told once.
  expect(instance.disarmed).toEqual([keeper.id]);
  run(instance, 1);
  expect(instance.disarmed).toEqual([]);
});

test('the ground trembles first, and whoever stays there is pushed away from the well', () => {
  const at = { x: TILE.x + 0.5, y: TILE.y + 0.5 };
  const { instance, overflows, map, player } = setUp(1, at);
  overflows.open(TILE);
  run(instance, RUMBLE_TICKS - 1);
  expect(stageOf(overflows)).toBe(OverflowStage.rumble);
  expect(map.isSolid(TILE.x, TILE.y)).toBe(false);
  expect(instance.monsters.size).toBe(0);
  run(instance, 1);
  expect(stageOf(overflows)).toBe(OverflowStage.first);
  expect(map.isSolid(TILE.x, TILE.y)).toBe(true);
  expect(instance.changes.isBlocked(player)).toBe(false);
  for (const monster of instance.monsters) expect(instance.changes.isBlocked(monster)).toBe(false);
});

test('the next wave does not wait forever for the last monster', () => {
  const { instance, overflows } = setUp();
  overflows.open(TILE);
  run(instance, RUMBLE_TICKS + WAVE_TICKS);
  expect(stageOf(overflows)).toBe(OverflowStage.second);
  expect(instance.monsters.size).toBe(WAVES.Meadows[0].length + WAVES.Meadows[1].length);
});

test('more players meet more monsters and a stronger miniboss', () => {
  const alone = setUp();
  const party = setUp(3);
  for (const { overflows, instance } of [alone, party]) {
    overflows.open(TILE);
    run(instance, RUMBLE_TICKS);
  }
  expect(alone.instance.monsters.size).toBe(WAVES.Meadows[0].length);
  expect(party.instance.monsters.size).toBe(2.5 * alone.instance.monsters.size);
  const [one, three] = [alone, party].map(({ instance, overflows, player }) => {
    overflows.tick();
    killAll(instance, player);
    for (let i = 0; i < 2; i++) {
      run(instance, PAUSE_TICKS);
      killAll(instance, player);
    }
    run(instance, PAUSE_TICKS);
    return [...instance.monsters][0]?.maxHp ?? 0;
  });
  expect(three).toBeGreaterThan(2 * (one ?? Infinity));
});

test('a well that everyone has left dries up with its monsters', () => {
  const { instance, overflows, map, before, player } = setUp();
  overflows.open(TILE);
  run(instance, RUMBLE_TICKS);
  Object.assign(player, { x: 20, y: 20 });
  run(instance, DRY_TICKS);
  expect(overflows.near(TILE)).toBeNull();
  expect(instance.monsters.size).toBe(0);
  expect(map.tiles).toEqual(before);
});

test('wells open near players who are doing something, far enough from the start', () => {
  const { instance, overflows, player } = setUp();
  const pass = (ticks: number, walks: boolean) => {
    for (let i = 0; i < ticks; i++) {
      // On the spot, back and forth.
      if (walks) instance.queueStep(player, { x: i % 2 ? 1 : -1, y: 0 });
      run(instance, 1);
    }
  };
  player.calm = 20;
  pass(100, false);
  expect(overflows.near(player)).toBeNull();
  pass(20, true);
  const well = overflows.near(player);
  expect(well).not.toBeNull();
  expect(Math.hypot((well?.x ?? 0) - player.x, (well?.y ?? 0) - player.y)).toBeGreaterThan(4);
  // The next one is minutes away.
  expect(player.calm).toBeGreaterThan(60 * 20);

  const novice = setUp(1, { x: SIZE / 2 + 20, y: SIZE / 2 });
  novice.player.calm = 1;
  for (let i = 0; i < 200; i++) {
    novice.instance.queueStep(novice.player, { x: i % 2 ? 1 : -1, y: 0 });
    run(novice.instance, 1);
  }
  expect(novice.overflows.near(novice.player)).toBeNull();
});

test('the last wave is led by the elite of the zone', () => {
  for (const { name, elite } of ZONES) {
    expect(WAVES[name][2]).toContain(elite);
    expect(WAVES[name].flat().filter((kind) => MONSTERS[kind].rank === 'elite')).toHaveLength(1);
  }
});
