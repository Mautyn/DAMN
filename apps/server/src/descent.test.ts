import {
  type Vector,
  DEEPER_LEVELS,
  ELIXIRS,
  itemFor,
  DUNGEONS,
  healingUnder,
  isBlocked,
  isDungeon,
  Location,
  newProgress,
  reduceDamage,
  riches,
  type CurseId,
  type Descent,
  type DungeonLocation,
} from '@damn/shared';
import { afterEach, expect, test, vi } from 'vitest';
import { hurt, playerStats, regenerate } from './combat.js';
import { generateDungeon } from './dungeon.js';
import { addReward, MAX_DROPS, rollLoot } from './loot.js';
import { reachable } from './outlands.js';
import { drink } from './potions.js';
import { World, type Instance, type Player, type Portal } from './world.js';

afterEach(() => void vi.restoreAllMocks());

const DEEP = [Location.bottom, Location.nightmares, Location.treasury];
const LEVEL = 50;

/** A player who has entered a dungeon from the Outlands. */
function descend(location: DungeonLocation = Location.bottom) {
  const world = new World(Location.outlands);
  const { instance: outlands, player } = world.join({ ...newProgress(), level: LEVEL }, 'mage');
  const at = { x: player.x, y: player.y };
  const portal = outlands.open(location, player, Infinity);
  const instance = world.travel(outlands, player, { to: location, portal });
  return { world, outlands, instance, player, at };
}

const bossOf = ({ monsters }: Instance) => {
  const boss = [...monsters].find(({ home }) => home.isBoss);
  if (!boss) throw new Error('No boss');
  return boss;
};

/** Lets a player kill the boss with a single blow. */
function defeat(instance: Instance, player: Player) {
  const boss = bossOf(instance);
  Object.assign(player, { x: boss.x, y: boss.y + 2, hp: 1e6 });
  boss.attackers.add(player);
  instance.queueShot(player, -Math.PI / 2);
  for (let i = 0; i < 40 && instance.monsters.has(boss); i++) {
    // Only the blow of the player counts.
    Object.assign(boss, { wait: 1000, hp: 1, phase: 9 });
    instance.tick();
  }
  expect(instance.monsters.has(boss)).toBe(false);
}

const wayDown = ({ portals }: Instance) => [...portals].find(({ to }) => isDungeon(to)) as Portal;

test('the boss leaves nothing on the ground and opens wells apart from each other', () => {
  for (const location of DEEP) {
    const { instance, player } = descend(location);
    expect(instance.descentOf(player)).toMatchObject({ depth: 0, isCleared: false, reward: [] });
    defeat(instance, player);
    expect(player.drops.filter(({ item }) => item.kind !== 'potion')).toEqual([]);
    const { reward, ways, isCleared } = instance.descentOf(player) ?? {};
    // A basic item and an elixir at least.
    expect(reward?.length).toBeGreaterThanOrEqual(2);
    expect(isCleared).toBe(true);
    expect(ways).toHaveLength(3);

    const portals = [...instance.portals];
    expect(portals).toHaveLength(4);
    const away = (a: Vector, b: Vector) => Math.hypot(a.x - b.x, a.y - b.y);
    for (const a of portals) {
      expect(isBlocked(instance.map, a.x, a.y)).toBe(false);
      // A player is never in reach of two of them.
      for (const b of portals) if (a !== b) expect(away(a, b)).toBeGreaterThan(3);
    }
  }
});

test('dungeons of other zones work as before', () => {
  const { instance, player } = descend(Location.crypt);
  expect(instance.descentOf(player)).toBeNull();
  defeat(instance, player);
  expect(wayDown(instance)).toBeUndefined();
  expect(player.progress.reward).toEqual([]);
  expect(player.drops.length).toBeGreaterThanOrEqual(2);
});

test('whoever leaves after the boss gets the reward where the first well was', () => {
  const { world, instance, player, at } = descend();
  defeat(instance, player);
  const items = player.progress.reward.map(({ item }) => item.id);
  const back = world.travel(instance, player, { to: Location.outlands });
  expect(back.location).toBe(Location.outlands);
  expect(player).toMatchObject({ ...at, curses: [] });
  expect(player.drops.map(({ item }) => item.id)).toEqual(items);
});

test('the teleport to town brings the reward too, but half of it while the boss lives', () => {
  const first = descend();
  defeat(first.instance, first.player);
  const { length } = first.player.progress.reward;
  first.world.travel(first.instance, first.player, { to: Location.town });
  expect(first.player.drops).toHaveLength(length);

  const { world, instance, player } = descend();
  defeat(instance, player);
  const portal = wayDown(instance);
  const deeper = world.travel(instance, player, { to: portal.to, portal });
  const held = player.progress.reward.length;
  expect(held).toBeGreaterThan(1);
  world.travel(deeper, player, { to: Location.town });
  expect(player).toMatchObject({ curses: [] });
  expect(player.drops).toHaveLength(Math.floor(held / 2));
});

test('a level down is another dungeon with a curse, and its boss adds to the reward', () => {
  const { world, instance, player, at } = descend();
  defeat(instance, player);
  const before = player.progress.reward;
  const portal = wayDown(instance);
  const next = instance.descentOf(player)?.ways.find((way) => way.portal === portal.id)?.curse;
  player.hp = 1;
  const deeper = world.travel(instance, player, { to: portal.to, portal });
  expect(player.hp).toBe(playerStats(player).hp);
  expect(deeper.location).not.toBe(instance.location);
  expect(deeper.descentOf(player)).toMatchObject({ depth: 1, curses: [next], isCleared: false });
  expect(player.curses).toEqual([next]);
  expect([...deeper.monsters].every(({ level }) => level === LEVEL + DEEPER_LEVELS)).toBe(true);
  defeat(deeper, player);
  expect(player.progress.reward.length).toBeGreaterThan(before.length);
  // Still the way out of the first dungeon.
  world.travel(deeper, player, { to: Location.outlands });
  expect(player).toMatchObject(at);
});

test('death takes half of the reward, also after the boss', () => {
  const { world, instance, player } = descend();
  defeat(instance, player);
  const held = player.progress.reward.length;
  player.hp = 1;
  const [monster] = instance.monsters;
  if (!monster) throw new Error('No monster');
  Object.assign(player, { x: monster.x, y: monster.y + 0.5 });
  for (let i = 0; i < 400 && !player.isDead; i++) {
    player.hp = Math.min(player.hp, 1);
    instance.tick();
  }
  expect(player.isDead).toBe(true);
  world.travel(instance, player, { to: Location.town });
  expect(player.drops).toHaveLength(Math.floor(held / 2));
  // Still saved with the character until it is picked up.
  expect(player.drops.map(({ itemId }) => itemId)).toEqual(
    player.progress.reward.map(({ id }) => id),
  );
});

test('whoever waits for their player in the arena is spared and does not keep the fight going', () => {
  const { instance, player } = descend();
  const boss = bossOf(instance);
  Object.assign(player, { x: boss.x, y: boss.y + 2, isAway: true });
  const { hp } = player;
  for (let i = 0; i < 200; i++) instance.tick();
  expect(player.hp).toBe(hp);
  expect(boss.state).toBe('idle');
  // Leaving in a fight saves nobody.
  player.combat = 100;
  for (let i = 0; i < 400 && !player.isDead; i++) instance.tick();
  expect(player.isDead).toBe(true);
});

test('a reward on the ground waits for a player who is away, but not for one who walks off', () => {
  const { world, instance, player } = descend();
  defeat(instance, player);
  const { length } = player.progress.reward;
  const outlands = world.travel(instance, player, { to: Location.outlands });
  outlands.monsters.clear();
  player.isAway = true;
  for (let i = 0; i < 3000; i++) outlands.tick();
  expect(player.drops).toHaveLength(length);
  world.travel(outlands, player, { to: Location.town });
  expect(player).toMatchObject({ drops: [], progress: { reward: [] } });
});

test('a party goes down together, and everyone has a reward of their own', () => {
  const world = new World(Location.outlands);
  const { instance: outlands, player } = world.join({ ...newProgress(), level: LEVEL }, 'mage');
  const { player: friend } = world.join({ ...newProgress(), level: LEVEL }, 'warrior');
  const entrance = outlands.open(Location.bottom, player, Infinity);
  const enter = (who: Player) =>
    world.travel(outlands, who, { to: Location.bottom, portal: entrance });
  const instance = enter(player);
  expect(enter(friend)).toBe(instance);
  bossOf(instance).attackers.add(friend);
  defeat(instance, player);
  const portal = wayDown(instance);
  const deeper = world.travel(instance, player, { to: portal.to, portal });
  expect(friend.progress.reward.length).toBeGreaterThanOrEqual(2);
  expect(world.travel(instance, friend, { to: portal.to, portal })).toBe(deeper);
});

test('too much of a reward leaves out basic items first', () => {
  const basic = itemFor('mage', 'weapon', 14, 'basic');
  const reward = addReward(
    addReward(
      [],
      Array.from({ length: MAX_DROPS - 1 }, () => basic),
    ),
    [ELIXIRS.hp, ELIXIRS.mana, ELIXIRS.attack],
  );
  expect(reward).toHaveLength(MAX_DROPS);
  expect(reward.filter(({ item }) => item.kind === 'elixir')).toHaveLength(3);
  const elixirs = Array.from({ length: MAX_DROPS + 2 }, () => ELIXIRS.hp);
  expect(addReward([], elixirs)).toHaveLength(MAX_DROPS);
});

/** A player under these curses, with nothing else around. */
function cursed(...curses: CurseId[]) {
  const { player } = new World(Location.town).join({ ...newProgress(), level: LEVEL }, 'mage');
  Object.assign(player, { curses, hp: 100, mana: 10 });
  player.progress.healthPotions = 1;
  return player;
}

test('curses weaken potions, healing, mana and defence', () => {
  const gain = (act: (player: Player) => void, ...curses: CurseId[]) => {
    const player = cursed(...curses);
    act(player);
    return { hp: player.hp - 100, mana: player.mana - 10 };
  };
  const sip = (player: Player) => drink(player, 'health');
  expect(gain(sip, 'thirst').hp).toBeCloseTo(gain(sip).hp / 2);
  expect(gain(regenerate).hp).toBeGreaterThan(0);
  expect(gain(regenerate, 'open-wounds').hp).toBe(0);
  expect(gain(regenerate, 'open-wounds').mana).toBe(gain(regenerate).mana);
  expect(gain(regenerate, 'silence').mana).toBeCloseTo(gain(regenerate).mana / 2);
  const blow = (player: Player) => void hurt(player, 90);
  expect(gain(blow).hp).toBeCloseTo(-reduceDamage(90, playerStats(cursed()).defence));
  expect(gain(blow, 'frailty').hp).toBeCloseTo(gain(blow).hp * 1.2);
});

test('every curse also takes away a part of the healing of a class item', () => {
  const healed = (...curses: CurseId[]) => {
    const { instance, player } = new World(Location.outlands).join(newProgress(), 'herbalist');
    instance.monsters.clear();
    // Open wounds in both cases, so that nothing else heals.
    Object.assign(player, { curses: ['open-wounds', ...curses], hp: 20 });
    instance.queueItem(player, player);
    for (let i = 0; i < 20; i++) instance.tick();
    return player.hp - 20;
  };
  expect(healed()).toBeGreaterThan(0);
  expect(healed('darkness', 'haste', 'swarm')).toBeCloseTo((healed() * 0.52) / 0.88);
  expect(healingUnder([])).toBe(1);
});

const level = (...curses: CurseId[]): Descent => ({ depth: curses.length, level: 52, curses });

test('the swarm fills every room, and haste drives every monster', () => {
  const count = (descent: Descent) => {
    let monsters = 0;
    for (let seed = 0; seed < 50; seed++)
      monsters += generateDungeon(Location.bottom, seed, descent).monsters.length;
    return monsters;
  };
  expect(count(level('swarm'))).toBeGreaterThan(1.1 * count(level('thirst')));
  const { monsters } = generateDungeon(Location.bottom, 1, level('haste'));
  expect(monsters.every(({ haste }) => haste === 1.2)).toBe(true);
});

test('a monster bursts with its last breath, and only under that curse', () => {
  const burst = (curses: CurseId[]) => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { world, instance, player } = descend();
    defeat(instance, player);
    const portal = instance.open(Location.treasury, player, Infinity, level(...curses));
    const deeper = world.travel(instance, player, { to: portal.to, portal });
    const victim = [...deeper.monsters].find(({ home }) => !home.isBoss);
    if (!victim) throw new Error('No monster');
    Object.assign(player, { x: victim.x, y: victim.y + 2, hp: 1e6 });
    victim.hp = 1;
    victim.wait = 1000;
    deeper.queueShot(player, -Math.PI / 2);
    for (let i = 0; i < 40 && deeper.monsters.has(victim); i++) deeper.tick();
    expect(deeper.monsters.has(victim)).toBe(false);
    return [...deeper.projectiles].filter(({ shooter }) => shooter === victim).length;
  };
  expect(burst(['last-breath'])).toBe(8);
  expect(burst(['thirst'])).toBe(0);
});

test.each(DEEP)(
  '300 deeper layouts of dungeon %i are shorter, and all can be finished',
  (location) => {
    const problems: string[] = [];
    for (let seed = 0; seed < 300; seed++) {
      const { map, start, monsters, secret } = generateDungeon(location, seed, level('thirst'));
      if (!secret !== !DUNGEONS[location].secret) problems.push(`${seed}: no secret`);
      const reached = reachable(map, start);
      if (!monsters.every(({ x, y }) => reached[Math.floor(y) * map.width + Math.floor(x)]))
        problems.push(`${seed}: no way to a monster`);
      if (!monsters.some(({ kind }) => kind === DUNGEONS[location].elite))
        problems.push(`${seed}: no elite`);
      if (monsters.length > 45) problems.push(`${seed}: ${monsters.length} monsters`);
    }
    expect(problems).toEqual([]);
  },
);

test('a deeper boss leaves rare items more often', () => {
  const player = { class: 'mage', luck: 100 } as const;
  const monster = { rank: 'boss', level: LEVEL } as const;
  // Between the usual chance of 40% and the 80% of depth 4.
  const rolls = [0.5, 0, 0, 0.9, 0.6, 0, 0, 0.9];
  const count = (riches?: number) => {
    let i = 0;
    return rollLoot({ ...monster, riches }, player, () => rolls[i++] ?? 0.9).length;
  };
  expect(riches({ depth: 0 })).toBe(1);
  expect(riches({ depth: 4 })).toBe(2);
  expect(riches({ depth: 99 })).toBe(3);
  expect(count()).toBe(1);
  expect(count(riches({ depth: 4 }))).toBe(2);
});
