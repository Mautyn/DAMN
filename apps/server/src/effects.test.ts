import {
  CLASS_ITEMS,
  CLASSES,
  itemFor,
  Kind,
  Location,
  MONSTERS,
  newProgress,
  playerDamage,
  reduceDamage,
  statsOf,
  TICKS_PER_SECOND,
  TileMap,
  toTicks,
  type ClassId,
  type ServerMessage,
  type Vector,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { shotsPerTick } from './combat.js';
import { createCooldowns, createItemState, type ItemState } from './effects.js';
import { carry } from './items.js';
import type { Monster } from './monsters.js';
import { Instance, World, type Player } from './world.js';

const HOME = { x: 50, y: 20, level: 1, kind: Kind.drowner };

/** A monster that stands still, never attacks and does not die, far from the starting point. */
function arena() {
  let id = 0;
  const instance = new Instance(() => ++id, new TileMap(100, 100), [HOME]);
  const [monster] = instance.monsters as unknown as Iterable<Monster>;
  if (!monster) throw new Error('No monster');
  monster.species = { ...monster.species, speed: 0, detection: 0, pattern: [] };
  monster.hp = monster.maxHp = 10_000;
  const addPlayer = (classId: ClassId, dx = -2, dy = 0) => {
    const { player } = new World().join(newProgress(), classId);
    Object.assign(player, { id: ++id, x: HOME.x + dx, y: HOME.y + dy });
    instance.players.add(player);
    return player;
  };
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) instance.tick();
  };
  /** Uses the item of a player and runs the tick in which it starts. */
  const use = (player: Player, at: Vector = HOME) => {
    instance.queueItem(player, at);
    run(1);
  };
  return { instance, monster, addPlayer, run, use };
}

const find = <T extends ServerMessage['t']>(messages: ServerMessage[], t: T) =>
  messages.find((message): message is Extract<ServerMessage, { t: T }> => message.t === t);

test.each(CLASSES)('the $name cannot skip the cooldown by asking all the time', ({ id }) => {
  const { instance, addPlayer, run } = arena();
  const player = addPlayer(id);
  const { duration, cooldown } = CLASS_ITEMS[id];
  const uses: number[] = [];
  const cycle = toTicks(duration + cooldown);
  let wasActive = false;
  for (let tick = 0; tick < 3 * cycle; tick++) {
    instance.queueItem(player, HOME);
    instance.queueItem(player, HOME);
    run(1);
    const isActive = player.item.active > 0;
    if (isActive && !wasActive) uses.push(tick);
    wasActive = isActive;
  }
  expect(uses).toEqual([0, cycle, 2 * cycle]);
});

test('no item works in town', () => {
  const world = new World(Location.town);
  const { instance, player } = world.join(newProgress(), 'herbalist');
  instance.queueItem(player, player);
  world.tick();
  expect(player.item).toMatchObject({ active: 0, cooldown: 0 });
});

test('the horn speeds up the user, and allies nearby half as much', () => {
  const { addPlayer, run, use } = arena();
  const warrior = addPlayer('warrior');
  const near = addPlayer('mage', -6);
  const far = addPlayer('mage', -8);
  const before = [warrior, near, far].map(shotsPerTick);
  use(warrior);
  const faster = [warrior, near, far].map((p, i) => shotsPerTick(p) / (before[i] ?? 0));
  expect(faster[0]).toBeCloseTo(1.4);
  expect(faster[1]).toBeCloseTo(1.2);
  expect(faster[2]).toBe(1);

  for (const [player, boost] of [
    [warrior, 1.15],
    [near, 1.075],
    [far, 1],
  ] as const) {
    const { x } = player;
    player.queue.push({ x: -1, y: 0 });
    run(1);
    const { speed } = statsOf(player.class, 1);
    expect(x - player.x).toBeCloseTo((speed * boost) / TICKS_PER_SECOND);
  }
  run(toTicks(4));
  expect([warrior, near, far].map(shotsPerTick)).toEqual(before);
});

test('two horns do not add up, and the stronger one wins', () => {
  const { instance, addPlayer, use } = arena();
  const [first, second] = [addPlayer('warrior'), addPlayer('warrior')];
  use(first);
  use(second);
  for (const { item } of [first, second]) expect(item.boost.fireRate).toBeCloseTo(1.4);
  const effects = find(instance.effectsNear(first), 'effects')?.effects;
  expect(effects?.map(({ player }) => player).sort()).toEqual([first.id, second.id]);
});

test('the lantern draws monsters away from others and reduces the damage taken', () => {
  const { monster, addPlayer, run, use } = arena();
  const mage = addPlayer('mage', 3);
  const welldigger = addPlayer('welldigger', -2);
  Object.assign(monster, { target: mage, state: 'chase' });
  use(welldigger);
  expect(monster.target).toBe(welldigger);
  expect(monster.attackers).toContain(welldigger);

  const [attack] = MONSTERS[Kind.drowner].pattern;
  if (!attack) throw new Error('No attack');
  monster.species = { ...monster.species, pattern: [{ ...attack, damage: 50, pause: 100 }] };
  const { hp } = welldigger;
  run(TICKS_PER_SECOND);
  const lost = reduceDamage(50, statsOf('welldigger', 1).defence) * 0.7;
  expect(hp - welldigger.hp).toBeGreaterThan(lost - hp * 0.01);
  expect(hp - welldigger.hp).toBeLessThanOrEqual(lost);
});

test('the lantern reaches only so far', () => {
  const { monster, addPlayer, use } = arena();
  use(addPlayer('welldigger', -CLASS_ITEMS.welldigger.radius - 0.1));
  expect(monster.target).toBeNull();
});

test('arrows rain on the target spot, slowing monsters while they last', () => {
  const { instance, monster, addPlayer, run, use } = arena();
  const archer = addPlayer('archer', -6);
  use(archer, { x: HOME.x + 1, y: HOME.y });
  expect(monster.pace).toBeCloseTo(0.6);
  expect(monster.hp).toBe(10_000);
  run(toTicks(2));
  const hit = reduceDamage(playerDamage(45, 0, statsOf('archer', 1).attack), 0.8);
  expect(10_000 - monster.hp).toBeCloseTo(2 * hit);
  expect(monster.pace).toBe(1);
  expect(monster.target).toBe(archer);
  instance.queueItem(archer, HOME);
  run(1);
  expect(monster.pace).toBe(1);
});

test('a spot out of range moves closer', () => {
  const { instance, addPlayer, use } = arena();
  const archer = addPlayer('archer', 0, 5);
  use(archer, { x: HOME.x + 30, y: HOME.y + 5 });
  const [effect] = find(instance.effectsNear(archer), 'effects')?.effects ?? [];
  expect(effect).toMatchObject({ x: HOME.x + CLASS_ITEMS.archer.range, y: HOME.y + 5 });
});

test('the tome explodes at once and then burns', () => {
  const { monster, addPlayer, run, use } = arena();
  const mage = addPlayer('mage');
  const { attack } = statsOf('mage', 1);
  const damage = (base: number) => reduceDamage(playerDamage(base, 0, attack), 0.8);
  use(mage);
  expect(10_000 - monster.hp).toBeCloseTo(damage(70));
  run(toTicks(2));
  expect(10_000 - monster.hp).toBeCloseTo(damage(70) + 2 * damage(15));
});

test('killing with an item gives XP', () => {
  const { instance, monster, addPlayer, use } = arena();
  const mage = addPlayer('mage');
  monster.hp = 1;
  use(mage);
  expect(instance.monsters.size).toBe(0);
  expect(mage.progress.xp).toBe(15);
});

test('monsters lose a cloaked player, and find them again when the cloak ends', () => {
  const { monster, addPlayer, run, use } = arena();
  monster.species = { ...monster.species, detection: 8 };
  const shade = addPlayer('shade');
  run(1);
  expect(monster.target).toBe(shade);
  use(shade);
  for (let i = 1; i < toTicks(3); i++) {
    expect(monster.target).toBeNull();
    run(1);
  }
  run(1);
  expect(monster.target).toBe(shade);
});

test('monsters around a cloaked player stay awake', () => {
  const { monster, addPlayer, run, use } = arena();
  const shade = addPlayer('shade');
  use(shade);
  monster.species = { ...monster.species, speed: 4 };
  monster.rest = 1;
  run(TICKS_PER_SECOND);
  expect(Math.hypot(monster.x - HOME.x, monster.y - HOME.y)).toBeGreaterThan(0);
});

test('a hurt monster that lost a cloaked player for good goes home', () => {
  const { monster, addPlayer, run, use } = arena();
  const shade = addPlayer('shade');
  Object.assign(monster, { target: shade, state: 'chase', hp: 9000, x: HOME.x + 3 });
  use(shade);
  run(toTicks(2.5));
  expect(monster).toMatchObject({ state: 'idle', hp: 9000 });
  run(toTicks(1));
  expect(monster.state).not.toBe('idle');
});

test('the first attack ends the cloak and deals more damage, the next one does not', () => {
  const { instance, monster, addPlayer, run, use } = arena();
  const shade = addPlayer('shade');
  const lostBy = () => {
    const before = monster.hp;
    instance.queueShot(shade, 0);
    run(TICKS_PER_SECOND);
    return before - monster.hp;
  };
  const { attack } = statsOf('shade', 1);
  const damage = playerDamage(20, 0, attack);
  use(shade);
  expect(lostBy()).toBeCloseTo(damage * 1.75 - 0.8);
  expect(shade.item.active).toBe(0);
  expect(monster.target).toBe(shade);
  expect(lostBy()).toBeCloseTo(damage - 0.8);
});

test('a dagger thrown before hiding does not give the player away', () => {
  const { instance, monster, addPlayer, run, use } = arena();
  const shade = addPlayer('shade', -4);
  instance.queueShot(shade, 0);
  run(1);
  use(shade);
  run(TICKS_PER_SECOND);
  expect(monster.hp).toBeLessThan(10_000);
  expect(monster.target).toBeNull();
  expect(monster.attackers).toContain(shade);
});

test('the censer heals the user and allies nearby, which counts as taking part', () => {
  const { monster, addPlayer, run, use } = arena();
  const herbalist = addPlayer('herbalist');
  const near = addPlayer('warrior', -6);
  const far = addPlayer('warrior', -8);
  for (const player of [herbalist, near, far]) player.hp = 10;
  monster.attackers.add(near);
  use(herbalist);
  run(toTicks(4) - 1);
  // Everyone also regains 1% per second.
  const healed = (hp: number, share: number) => 10 + hp * (share + 0.04);
  expect(herbalist.hp).toBeCloseTo(healed(105, 0.3), 0);
  expect(near.hp).toBeCloseTo(healed(150, 0.3), 0);
  expect(far.hp).toBeCloseTo(healed(150, 0), 0);
  expect(monster.attackers).toContain(herbalist);
});

test('healing never gives more than full HP and does not count when nobody needs it', () => {
  const { monster, addPlayer, run, use } = arena();
  const herbalist = addPlayer('herbalist');
  const ally = addPlayer('mage');
  monster.attackers.add(ally);
  use(herbalist);
  run(TICKS_PER_SECOND);
  expect([herbalist.hp, ally.hp]).toEqual([105, 90]);
  expect(monster.attackers).not.toContain(herbalist);
});

test('a better tier strengthens the effect, but does not shorten the cooldown', () => {
  const { addPlayer, use } = arena();
  const warrior = addPlayer('warrior');
  const item = itemFor('warrior', 'classItem', 6, 'basic');
  carry(warrior, [null, { id: '1', item }]);
  use(warrior);
  expect(warrior.item.boost.fireRate).toBeCloseTo(1.64);
  expect(warrior.item.cooldown).toBe(toTicks(14));
});

test('everyone nearby learns about an effect once when it starts and once when it ends', () => {
  const { instance, addPlayer, run, use } = arena();
  const herbalist = addPlayer('herbalist');
  const [near, far] = [addPlayer('mage', 10), addPlayer('mage', 40)];
  const tell = () => [herbalist, near, far].map((player) => instance.effectsNear(player));
  expect(tell().map((messages) => messages.map((message) => message.t))).toEqual([
    ['status'],
    ['status'],
    ['status'],
  ]);
  use(herbalist);
  const [own = [], others = [], none] = tell();
  expect(find(own, 'status')).toMatchObject({ active: toTicks(4), cooldown: toTicks(14) });
  const effect = { class: 'herbalist', player: herbalist.id };
  expect(find(own, 'effects')).toMatchObject({ effects: [effect] });
  expect(others).toMatchObject([{ t: 'effects', effects: [effect] }]);
  expect(none).toEqual([]);

  run(toTicks(4) - 1);
  expect(tell()).toEqual([[], [], []]);
  run(1);
  expect(tell()[1]).toEqual([{ t: 'effects', effects: [] }]);
});

test('death ends the effects of the player, but not the cooldown', () => {
  const { instance, monster, addPlayer, run, use } = arena();
  const warrior = addPlayer('warrior');
  use(warrior);
  const [attack] = MONSTERS[Kind.drowner].pattern;
  if (!attack) throw new Error('No attack');
  monster.species = { ...monster.species, pattern: [attack], detection: 8 };
  warrior.hp = 0.001;
  for (let i = 0; i < toTicks(2) && !warrior.isDead; i++) {
    warrior.hp = 0.001;
    run(1);
  }
  expect(warrior.isDead).toBe(true);
  expect(warrior.item).toMatchObject({ active: 0, boost: { speed: 1 } });
  expect(warrior.item.cooldown).toBeGreaterThan(toTicks(13));
  run(1);
  expect(find(instance.effectsNear(warrior), 'effects')).toBeUndefined();
});

test('going to another place ends the effect, but not the cooldown', () => {
  const world = new World(Location.outlands);
  const { instance, player } = world.join(newProgress(), 'warrior');
  instance.queueItem(player, player);
  world.tick();
  instance.effectsNear(player);
  const town = world.travel(instance, player, { to: Location.town });
  world.tick();
  expect(find(town.effectsNear(player), 'status')).toEqual({
    t: 'status',
    active: 0,
    cooldown: toTicks(14) - 1,
    speed: 1,
    fireRate: 1,
  });
});

test('leaving the game and coming back does not skip the cooldown', () => {
  let time = 1_000_000;
  const cooldowns = createCooldowns(() => time);
  const back = (character: number) => {
    const item: ItemState = createItemState();
    cooldowns.restore(character, item);
    return item.cooldown;
  };
  cooldowns.keep(7, { ...createItemState(), active: 40, cooldown: 280 });
  time += 6000;
  cooldowns.keep(8, createItemState());
  expect(back(7)).toBe(200);
  expect(back(8)).toBe(0);
  time += 10_000;
  expect(back(7)).toBe(0);
});
