import {
  CLASS_ITEMS,
  CLASSES,
  ITEM_KINDS,
  itemFor,
  Kind,
  Location,
  MONSTERS,
  monsterDefence,
  newProgress,
  partsOf,
  playerDamage,
  reduceDamage,
  statsOf,
  TICKS_PER_SECOND,
  Tile,
  TileMap,
  toTicks,
  WAVE,
  type ClassId,
  type ServerMessage,
  type Vector,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { shotsPerTick } from './combat.js';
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
  const uses: number[] = [];
  const cycle = toTicks(CLASS_ITEMS[id].cooldown);
  for (let tick = 0; tick < 3 * cycle; tick++) {
    const { mana } = player;
    instance.queueItem(player, HOME);
    instance.queueItem(player, HOME);
    run(1);
    if (player.mana < mana) uses.push(tick);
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
  expect(faster[0]).toBeCloseTo(1.3);
  expect(faster[1]).toBeCloseTo(1.15);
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

test.each(['warrior', 'welldigger', 'shade', 'herbalist'] as const)(
  'using the item of the %s again makes the effect last longer, but not stronger',
  (id) => {
    const { instance, addPlayer, run, use } = arena();
    // Away from the monster, because thorns heal for every one they hurt.
    const player = addPlayer(id, -20);
    const duration = toTicks(CLASS_ITEMS[id].duration);
    const cooldown = toTicks(CLASS_ITEMS[id].cooldown);
    use(player);
    const { speed, fireRate } = player.item.boost;
    instance.effectsNear(player);
    run(cooldown - 1);
    use(player);
    expect(player.item).toMatchObject({
      active: 2 * duration - cooldown,
      boost: { speed, fireRate },
    });
    const messages = instance.effectsNear(player);
    expect(find(messages, 'effects')?.effects).toHaveLength(1);
    // The client has to know about every use, also while the effect lasts.
    expect(find(messages, 'status')).toMatchObject({ active: player.item.active, cooldown });

    player.hp = 10;
    run(TICKS_PER_SECOND);
    const { hp } = statsOf(id, 1);
    const healed = id === 'herbalist' ? CLASS_ITEMS[id].healing / CLASS_ITEMS[id].duration : 0;
    expect(player.hp).toBeCloseTo(10 + hp * (healed + 0.01), 0);

    run(2 * duration - cooldown - TICKS_PER_SECOND - 1);
    expect(find(instance.effectsNear(player), 'effects')).toBeUndefined();
    run(1);
    expect(player.item.active).toBe(0);
    expect(player.item.boost.speed).toBe(1);
    expect(find(instance.effectsNear(player), 'effects')?.effects).toEqual([]);
  },
);

test('a second explosion does not end the first fire', () => {
  const { instance, monster, addPlayer, run, use } = arena();
  const mage = addPlayer('mage');
  use(mage);
  run(toTicks(CLASS_ITEMS.mage.cooldown) - 1);
  use(mage);
  expect(find(instance.effectsNear(mage), 'effects')?.effects).toHaveLength(2);
  expect(mage.item.active).toBe(toTicks(CLASS_ITEMS.mage.duration));
  run(toTicks(CLASS_ITEMS.mage.duration));
  const { attack } = statsOf('mage', 1);
  const damage = (base: number) => reduceDamage(playerDamage(base, 0, attack), monsterDefence(1));
  expect(10_000 - monster.hp).toBeCloseTo(2 * damage(45) + 4 * damage(12));
});

test('two horns do not add up, and the stronger one wins', () => {
  const { instance, addPlayer, use } = arena();
  const [first, second] = [addPlayer('warrior'), addPlayer('warrior')];
  use(first);
  use(second);
  for (const { item } of [first, second]) expect(item.boost.fireRate).toBeCloseTo(1.3);
  const effects = find(instance.effectsNear(first), 'effects')?.effects;
  expect(effects?.map(({ player }) => player).sort()).toEqual([first.id, second.id]);
});

test('the lantern draws monsters away from others', () => {
  const { monster, addPlayer, use } = arena();
  const mage = addPlayer('mage', 3);
  const welldigger = addPlayer('welldigger', -2);
  Object.assign(monster, { target: mage, state: 'chase' });
  use(welldigger);
  expect(monster.target).toBe(welldigger);
  expect(monster.attackers).toContain(welldigger);
});

test('the lantern reaches only so far', () => {
  const { monster, addPlayer, use } = arena();
  use(addPlayer('welldigger', -CLASS_ITEMS.welldigger.radius - 0.1));
  expect(monster.target).toBeNull();
});

test('arrows rain on the target spot, slowing monsters while they last', () => {
  const { monster, addPlayer, run, use } = arena();
  const archer = addPlayer('archer', -6);
  use(archer, { x: HOME.x + 1, y: HOME.y });
  expect(monster.pace).toBeCloseTo(0.6);
  expect(monster.hp).toBe(10_000);
  run(toTicks(2));
  const hit = reduceDamage(playerDamage(20, 0, statsOf('archer', 1).attack), monsterDefence(1));
  expect(10_000 - monster.hp).toBeCloseTo(4 * hit);
  expect(monster.pace).toBe(1);
  expect(monster.target).toBe(archer);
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
  const damage = (base: number) => reduceDamage(playerDamage(base, 0, attack), monsterDefence(1));
  use(mage);
  expect(10_000 - monster.hp).toBeCloseTo(damage(45));
  run(toTicks(2));
  expect(10_000 - monster.hp).toBeCloseTo(damage(45) + 2 * damage(12));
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

test('a monster far from home that lost a cloaked player for good goes back', () => {
  const { monster, addPlayer, run, use } = arena();
  const shade = addPlayer('shade');
  Object.assign(monster, { target: shade, state: 'chase', x: HOME.x + 4 });
  use(shade);
  run(toTicks(2.5));
  expect(monster.state).toBe('idle');
  run(toTicks(1));
  expect(monster.state).not.toBe('idle');
});

test('the first attack ends the cloak and throws a fan of stronger daggers, the next one does not', () => {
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
  use(shade, shade);
  // Two tiles away the outer two of the five pass by.
  expect(lostBy()).toBeCloseTo(3 * ((damage * 1.75) / 2 - monsterDefence(1)));
  expect(shade.item.active).toBe(0);
  expect(monster.target).toBe(shade);
  expect(lostBy()).toBeCloseTo(damage - monsterDefence(1));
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
  // Out of reach of the thorns, which heal as well.
  monster.x += 3;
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
  const herbalist = addPlayer('herbalist', -5);
  const ally = addPlayer('mage');
  monster.attackers.add(ally);
  use(herbalist);
  run(TICKS_PER_SECOND);
  expect([herbalist.hp, ally.hp]).toEqual([105, 90]);
  expect(monster.attackers).not.toContain(herbalist);
});

test('a better tier strengthens the effect', () => {
  const { addPlayer, use } = arena();
  const warrior = addPlayer('warrior');
  const item = itemFor('warrior', 'classItem', 6, 'basic');
  carry(warrior, [null, { id: '1', item }]);
  use(warrior);
  expect(warrior.item.boost.fireRate).toBeCloseTo(1.48);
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
  expect(find(own, 'status')).toMatchObject({ active: toTicks(4), cooldown: toTicks(1) });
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
  warrior.item.cooldown = toTicks(5);
  for (let i = 0; i < toTicks(4) && !warrior.isDead; i++) {
    warrior.hp = 0.001;
    run(1);
  }
  expect(warrior.isDead).toBe(true);
  expect(warrior.item).toMatchObject({ active: 0, boost: { speed: 1 } });
  expect(warrior.item.cooldown).toBeGreaterThan(0);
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
    cooldown: toTicks(1) - 1,
    speed: 1,
    fireRate: 1,
    fans: false,
  });
});

test('an item costs mana and does not work without it', () => {
  const { addPlayer, run, use } = arena();
  const mage = addPlayer('mage');
  const { mana: cost } = CLASS_ITEMS.mage;
  use(mage);
  expect(mage.mana).toBeCloseTo(120 - cost);
  run(toTicks(3));
  mage.mana = cost - 1;
  use(mage);
  expect(mage.item.active).toBe(0);
  expect(mage.mana).toBeLessThan(cost);
  // 2% of the full mana per second.
  run(TICKS_PER_SECOND);
  expect(mage.mana).toBeGreaterThan(cost);
  use(mage);
  expect(mage.item.active).toBeGreaterThan(0);
});

const featsIn = (messages: ServerMessage[]) =>
  messages.flatMap((message) => (message.t === 'feat' ? [message] : []));
/** The damage of one hit on the monster by a character of level 1. */
const hitBy = (id: ClassId, base: number) =>
  reduceDamage(playerDamage(base, 0, statsOf(id, 1).attack), monsterDefence(1));

test('the horn sends a blade that hurts and stuns everything on its way once, also a boss', () => {
  for (const rank of ['regular', 'boss'] as const) {
    const { instance, monster, addPlayer, run, use } = arena();
    monster.species = { ...monster.species, rank };
    const { blade } = CLASS_ITEMS.warrior;
    const warrior = addPlayer('warrior', -8);
    const { x, y } = warrior;
    use(warrior);
    expect(warrior).toMatchObject({ x, y });
    expect(monster.hp).toBe(10_000);
    const [cleave] = featsIn(instance.effectsNear(warrior));
    expect(cleave).toMatchObject({ feat: 'cleave', player: warrior.id, x, y });
    expect(cleave?.spots).toEqual([{ x: expect.closeTo(x + blade.reach) as number, y }]);
    let stuns = 0;
    for (let i = 0; i < toTicks(blade.reach / blade.speed) + 2; i++) {
      run(1);
      stuns += featsIn(instance.effectsNear(warrior)).filter(({ feat }) => feat === 'stun').length;
    }
    expect(10_000 - monster.hp).toBeCloseTo(hitBy('warrior', blade.damage));
    expect(stuns).toBe(rank === 'boss' ? 0 : 1);
  }
});

test('a wall stops the blade', () => {
  const { instance, monster, addPlayer, run, use } = arena();
  const warrior = addPlayer('warrior', -6);
  instance.map.fill(Tile.wall, HOME.x - 3, HOME.y - 5, 1, 10);
  use(warrior);
  run(20);
  expect(monster.hp).toBe(10_000);
});

test('while the horn works, the sword reaches farther and cuts through', () => {
  const { instance, addPlayer, run, use } = arena();
  const warrior = addPlayer('warrior', -9);
  const shot = () => {
    instance.projectiles.clear();
    warrior.charge = 1;
    instance.queueShot(warrior, Math.PI);
    run(1);
    return [...instance.projectiles][0]?.flight.shot;
  };
  const { range } = warrior.weapon;
  expect(shot()).toMatchObject({ range, piercing: false });
  use(warrior);
  const { fan } = CLASS_ITEMS.warrior;
  expect(shot()).toMatchObject({ range: range + fan.reach, piercing: true, look: fan.look });
  run(toTicks(CLASS_ITEMS.warrior.duration));
  expect(shot()).toMatchObject({ range, piercing: false });
});

test('the shade cannot blink through a wall', () => {
  const { instance, addPlayer, use } = arena();
  const player = addPlayer('shade', -4);
  instance.map.fill(Tile.wall, HOME.x - 2, HOME.y - 5, 1, 10);
  use(player);
  expect(player.x).toBeLessThan(HOME.x - 2);
  expect(player.x).toBeGreaterThan(HOME.x - 2.5);
});

test('a blink stops the teleport to town', () => {
  const { addPlayer, use } = arena();
  const player = addPlayer('shade', -9);
  player.teleport = 50;
  use(player, player);
  expect(player.teleport).toBe(49);
  player.item.cooldown = 0;
  use(player);
  expect(player.teleport).toBeNull();
});

test('the daggers from hiding pierce, and usual ones do not', () => {
  const { instance, addPlayer, run, use } = arena();
  const shade = addPlayer('shade', -9);
  const pierces = () => {
    instance.projectiles.clear();
    shade.charge = 1;
    instance.queueShot(shade, 0);
    run(1);
    return [...instance.projectiles].map(({ flight }) => flight.shot.piercing);
  };
  use(shade, shade);
  expect(pierces()).toEqual([true, true, true, true, true]);
  expect(pierces()).toEqual([false]);
});

test('a jump ends at the mouse when that is close', () => {
  const { addPlayer, use } = arena();
  const shade = addPlayer('shade', -9);
  use(shade, { x: shade.x + 1, y: HOME.y + 1 });
  expect(shade).toMatchObject({
    x: expect.closeTo(HOME.x - 8) as number,
    y: expect.closeTo(HOME.y + 1) as number,
  });
});

/** Lets the monster fire once at a player, from close by. */
function shootAt(instance: Instance, monster: Monster, player: Player) {
  const [attack] = MONSTERS[Kind.drowner].pattern;
  if (!attack) throw new Error('No attack');
  const angle = Math.atan2(player.y - monster.y, player.x - monster.x);
  // @ts-expect-error Private, because only monsters decide when to fire.
  instance.fire(monster, attack, angle);
}

test('each stone of the lantern stops one projectile and strikes back, also at a boss', () => {
  const { instance, monster, addPlayer, run, use } = arena();
  monster.species = { ...monster.species, rank: 'boss' };
  const welldigger = addPlayer('welldigger', -4);
  const { stones } = CLASS_ITEMS.welldigger;
  use(welldigger);
  expect(featsIn(instance.effectsNear(welldigger))).toMatchObject([{ feat: 'raise' }]);
  const { hp } = welldigger;
  for (let i = 1; i <= stones.count; i++) {
    shootAt(instance, monster, welldigger);
    for (let j = 0; j < 40 && welldigger.item.stones > stones.count - i; j++) run(1);
    welldigger.item.active = toTicks(2);
    expect(welldigger.item.stones).toBe(stones.count - i);
  }
  expect(welldigger.hp).toBeGreaterThanOrEqual(hp);
  run(toTicks(stones.delay) + 1);
  expect(10_000 - monster.hp).toBeCloseTo(stones.count * hitBy('welldigger', stones.damage));
  // Nothing is left to stop the next one.
  shootAt(instance, monster, welldigger);
  let least = hp;
  for (let i = 0; i < 30; i++) {
    run(1);
    least = Math.min(least, welldigger.hp);
  }
  expect(least).toBeLessThan(hp);
});

test('stones that stopped nothing fly at a monster in the end, or at the next use', () => {
  const { stones, duration, cooldown } = CLASS_ITEMS.welldigger;
  for (const isUsedAgain of [false, true]) {
    const { monster, addPlayer, run, use } = arena();
    const welldigger = addPlayer('welldigger', -5);
    use(welldigger);
    run(toTicks(isUsedAgain ? cooldown : duration) - 1);
    expect(monster.hp).toBe(10_000);
    if (isUsedAgain) use(welldigger);
    run(toTicks(stones.delay) + 1);
    expect(monster.hp).toBeLessThan(10_000 - 2 * hitBy('welldigger', stones.damage));
    expect(welldigger.item.stones).toBe(isUsedAgain ? stones.count : 0);
  }
});

test('stones do not fly at monsters behind a wall', () => {
  const { instance, monster, addPlayer, run, use } = arena();
  const welldigger = addPlayer('welldigger', -5);
  instance.map.fill(Tile.wall, HOME.x - 3, HOME.y - 5, 1, 10);
  use(welldigger);
  run(toTicks(CLASS_ITEMS.welldigger.duration) + 20);
  expect(welldigger.item.stones).toBe(0);
  expect(monster.hp).toBe(10_000);
});

test('while arrows fall, the bow shoots three weaker arrows', () => {
  const { instance, addPlayer, run, use } = arena();
  const archer = addPlayer('archer', -8);
  const shots = () => {
    instance.projectiles.clear();
    archer.charge = 1;
    instance.queueShot(archer, Math.PI);
    run(1);
    return [...instance.projectiles].map(({ damage }) => damage);
  };
  const [usual = 0] = shots();
  use(archer);
  const { part } = CLASS_ITEMS.archer.fan;
  const weaker = expect.closeTo(usual * part) as number;
  expect(shots()).toEqual([weaker, weaker, weaker]);
  expect(find(instance.effectsNear(archer), 'status')?.fans).toBe(true);
  run(toTicks(CLASS_ITEMS.archer.duration));
  expect(shots()).toEqual([usual]);
  expect(find(instance.effectsNear(archer), 'status')?.fans).toBe(false);
});

test('a kill from hiding gives mana back once', () => {
  const { instance, monster, addPlayer, run, use } = arena();
  const shade = addPlayer('shade', -1.5);
  use(shade, shade);
  monster.hp = 1;
  const { mana } = shade;
  instance.queueShot(shade, 0);
  run(10);
  expect(instance.monsters.size).toBe(0);
  const regained = (10 * 0.02 * statsOf('shade', 1).mana) / TICKS_PER_SECOND;
  expect(shade.mana - mana).toBeCloseTo(CLASS_ITEMS.shade.refund + regained);
});

test('what a tome kills explodes, and that can kill the next one', () => {
  let id = 0;
  const homes = [0, 3, 4.5, 6, 9].map((away) => ({ ...HOME, x: HOME.x + away }));
  const instance = new Instance(() => ++id, new TileMap(100, 100), homes);
  for (const monster of instance.monsters) {
    monster.species = { ...monster.species, speed: 0, detection: 0, pattern: [] };
    monster.hp = 1;
  }
  const { player } = new World().join(newProgress(), 'mage');
  Object.assign(player, { id: ++id, x: HOME.x - 4, y: HOME.y });
  instance.players.add(player);
  instance.queueItem(player, { x: HOME.x + 1.5, y: HOME.y });
  let blasts = 0;
  for (let i = 0; i < TICKS_PER_SECOND; i++) {
    instance.tick();
    blasts += featsIn(instance.effectsNear(player)).length;
  }
  // Those at 0 and 3 die of the item itself, the next two of the chain, and the last is too far.
  expect([...instance.monsters].map(({ x }) => x)).toEqual([HOME.x + 9]);
  expect(blasts).toBe(4);
});

test('thorns hurt monsters nearby every second and heal more for each', () => {
  const { instance, monster, addPlayer, run, use } = arena();
  const herbalist = addPlayer('herbalist');
  herbalist.hp = 10;
  use(herbalist);
  run(TICKS_PER_SECOND);
  const { thorns, healing } = CLASS_ITEMS.herbalist;
  expect(10_000 - monster.hp).toBeCloseTo(hitBy('herbalist', thorns.damage));
  const { hp } = statsOf('herbalist', 1);
  expect(herbalist.hp).toBeCloseTo(10 + hp * (healing / 4 + 0.01 + thorns.healing), 0);
  expect(instance.monsters.size).toBe(1);
});

test('monsters caught by thorns take more damage from everyone for a while', () => {
  const { instance, monster, addPlayer, run, use } = arena();
  const herbalist = addPlayer('herbalist');
  // Too far away for the thorns to heal.
  const archer = addPlayer('archer', -6, 1);
  const hit = () => {
    const before = monster.hp;
    // @ts-expect-error Private, because only projectiles and items decide when to hit.
    instance.hit(monster, archer, 50);
    return before - monster.hp;
  };
  const usual = hit();
  use(herbalist);
  run(TICKS_PER_SECOND);
  const { weakness, seconds } = CLASS_ITEMS.herbalist.thorns;
  expect(hit()).toBeCloseTo(usual * (1 + weakness));
  // After the last thorns.
  run(toTicks(CLASS_ITEMS.herbalist.duration + seconds));
  expect(hit()).toBeCloseTo(usual);
});

/** Equips this many parts of the Drowned Crown. */
function crown(player: Player, count: number) {
  const parts = partsOf('crown', player.class).slice(0, count);
  carry(
    player,
    ITEM_KINDS.map((kind) => {
      const item = parts.find((part) => part.kind === kind);
      return item ? { id: kind, item } : null;
    }),
  );
}

test.each(CLASSES)('a whole crown lets the item of the $name push monsters away', ({ id }) => {
  const { instance, monster, addPlayer, run, use } = arena();
  const player = addPlayer(id);
  crown(player, 3);
  use(player, player);
  run(10);
  expect(monster.x).toBeLessThanOrEqual(HOME.x);
  Object.assign(monster, { x: HOME.x, y: HOME.y });
  expect(find(instance.effectsNear(player), 'wave')).toBeUndefined();

  run(toTicks(CLASS_ITEMS[id].duration + CLASS_ITEMS[id].cooldown));
  crown(player, 4);
  player.mana = 100;
  // The wave starts at the player, wherever the item is aimed.
  use(player, id === 'shade' ? player : { x: HOME.x + 3, y: HOME.y });
  expect(find(instance.effectsNear(player), 'wave')).toEqual({ t: 'wave', x: player.x, y: HOME.y });
  run(toTicks(WAVE.seconds));
  expect(monster.x).toBeCloseTo(HOME.x + WAVE.push);
  expect(monster.y).toBeCloseTo(HOME.y);
  expect(find(instance.effectsNear(player), 'wave')).toBeUndefined();
  run(5);
  expect(monster.x).toBeCloseTo(HOME.x + WAVE.push);
});

test('a wave stops at walls and moves neither bosses nor whoever is too far', () => {
  const pushed = (change: (monster: Monster, player: Player) => void) => {
    const { instance, monster, addPlayer, run, use } = arena();
    const player = addPlayer('herbalist');
    instance.map.fill(Tile.wall, HOME.x + 2, HOME.y - 2, 1, 5);
    crown(player, 4);
    change(monster, player);
    const { x } = monster;
    use(player);
    run(toTicks(WAVE.seconds));
    return monster.x - x;
  };
  expect(pushed(() => {})).toBeCloseTo(1.7);
  expect(pushed((_, player) => (player.x = HOME.x - WAVE.radius - 0.1))).toBe(0);
  for (const rank of ['miniboss', 'boss'] as const)
    expect(pushed((monster) => (monster.species = { ...monster.species, rank }))).toBe(0);
});
