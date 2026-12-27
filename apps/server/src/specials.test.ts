import {
  CLASS_ITEMS,
  ITEMS,
  Kind,
  monsterDefence,
  newProgress,
  playerDamage,
  reduceDamage,
  SPECIALS,
  statsOf,
  TICKS_PER_SECOND,
  TileMap,
  toTicks,
  type ClassId,
  type Item,
  type SpecialId,
  type Vector,
} from '@damn/shared';
import { expect, test } from 'vitest';
import { playerStats, speedOf } from './combat.js';
import { carry } from './items.js';
import type { Monster } from './monsters.js';
import { Instance, World, type Player } from './world.js';

const HOME = { x: 50, y: 20, level: 1, kind: Kind.drowner };

/** Monsters that stand still, never attack and do not die, at these distances to the right. */
function arena(...distances: number[]) {
  let id = 0;
  const homes = distances.map((away) => ({ ...HOME, x: HOME.x + away }));
  const instance = new Instance(() => ++id, new TileMap(100, 100), homes);
  const monsters = [...instance.monsters];
  for (const monster of monsters) {
    monster.species = { ...monster.species, speed: 0, detection: 0, pattern: [] };
    monster.hp = monster.maxHp = 10_000;
  }
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) instance.tick();
  };
  /** A player with an item that has this special, or with none. */
  const addPlayer = (classId: ClassId, special: SpecialId | null, at: Vector = HOME) => {
    const { player } = new World().join(newProgress(), classId);
    Object.assign(player, { id: ++id, x: at.x, y: at.y });
    instance.players.add(player);
    const item = [...ITEMS.values()].find(
      (one) => one.class === classId && one.kind === 'classItem' && one.special === special,
    );
    if (special) carry(player, [null, { id: '1', item: item as Item }]);
    return player;
  };
  const use = (player: Player, at: Vector = HOME) => {
    instance.queueItem(player, at);
    run(1);
  };
  const lost = () => monsters.map(({ hp }) => 10_000 - hp);
  return { instance, monsters, addPlayer, run, use, lost };
}

const damageOf = (player: Player, base: number) =>
  reduceDamage(playerDamage(base, player.item.tier, playerStats(player).attack), monsterDefence(1));

const strikesFor = (instance: Instance, player: Player) =>
  instance.effectsNear(player).flatMap((message) => (message.t === 'strikes' ? [message] : []));

test('hounds bite the two nearest monsters every second, as long as the horn lasts', () => {
  const { addPlayer, run, use, lost } = arena(4, 1, 2, 6);
  const player = addPlayer('warrior', 'hounds');
  use(player);
  const blade = damageOf(player, CLASS_ITEMS.warrior.blade.damage);
  run(toTicks(CLASS_ITEMS.warrior.duration) + 40);
  const all = blade + CLASS_ITEMS.warrior.duration * damageOf(player, SPECIALS.hounds.damage);
  const [far, near, second, outside] = lost();
  expect([near, second]).toEqual([expect.closeTo(all), expect.closeTo(all)]);
  // Only the blade gets there.
  expect([far, outside]).toEqual([expect.closeTo(blade), expect.closeTo(blade)]);
});

test('using the item again does not double what works every second', () => {
  const { addPlayer, run, use, lost } = arena(1);
  const player = addPlayer('welldigger', 'dragonfire');
  use(player);
  run(TICKS_PER_SECOND - 1);
  use(player);
  run(TICKS_PER_SECOND - 1);
  // The stones of the first use.
  const { count, damage } = CLASS_ITEMS.welldigger.stones;
  const stones = damageOf(player, count * damage);
  expect(lost()[0]).toBeCloseTo(stones + 2 * damageOf(player, SPECIALS.dragonfire.damage));
});

test('a stampede hurts monsters and pushes them away', () => {
  const { monsters, addPlayer, run, use, lost } = arena(2, 4);
  const player = addPlayer('warrior', 'stampede');
  use(player);
  run(10);
  const blade = damageOf(player, CLASS_ITEMS.warrior.blade.damage);
  expect(lost()).toEqual([
    expect.closeTo(blade + damageOf(player, SPECIALS.stampede.damage)),
    expect.closeTo(blade),
  ]);
  expect(monsters.map(({ x }) => x - HOME.x)).toEqual([expect.closeTo(5), 4]);
});

test('lost souls heal more when there are more monsters, up to a limit', () => {
  const healed = (count: number) => {
    const { addPlayer, use } = arena(...Array.from({ length: count }, () => 2));
    const player = addPlayer('welldigger', 'souls');
    player.hp = 10;
    use(player);
    // Without the healing that everyone has.
    return (player.hp - 10) / playerStats(player).hp - 0.02 / TICKS_PER_SECOND / 2;
  };
  expect(healed(0)).toBeCloseTo(0, 2);
  expect(healed(2)).toBeCloseTo(2 * SPECIALS.souls.share, 2);
  expect(healed(9)).toBeCloseTo(SPECIALS.souls.most, 2);
});

test('wisps speed up only the user, and a dance also allies nearby', () => {
  const { addPlayer, run, use } = arena();
  const welldigger = addPlayer('welldigger', 'wisps');
  const mage = addPlayer('mage', null);
  const far = addPlayer('mage', null, { x: HOME.x + 6, y: HOME.y });
  const herbalist = addPlayer('herbalist', 'dance');
  const faster = () =>
    [welldigger, mage, far, herbalist].map((player) => speedOf(player) / playerStats(player).speed);
  use(welldigger);
  expect(faster()).toEqual([expect.closeTo(1.3), 1, 1, 1]);
  use(herbalist);
  expect(faster()).toEqual([1.3, 1.25, 1, 1.25].map((speed) => expect.closeTo(speed) as number));
  run(toTicks(4));
  expect(faster()).toEqual([1, 1, 1, 1]);
});

test('ravens bring mana for the monsters under them', () => {
  const { addPlayer, use } = arena(0, 1);
  const [plain, player] = [addPlayer('archer', null), addPlayer('archer', 'ravens')];
  use(plain);
  use(player);
  const spent = ({ mana, class: id }: Player) => statsOf(id, 1).mana - mana;
  expect(spent(player)).toBeGreaterThan(CLASS_ITEMS.archer.mana - 6 - 0.2);
  expect(spent(player)).toBeLessThanOrEqual(CLASS_ITEMS.archer.mana - 6);
  expect(spent(plain)).toBeGreaterThan(CLASS_ITEMS.archer.mana - 0.2);
});

test.each([
  ['archer', 'jaws'],
  ['mage', 'gaze'],
] as const)('the item of the %s with %s holds monsters, but not bosses', (id, special) => {
  const { monsters, addPlayer, run, use } = arena(0, 0);
  const [monster, boss] = monsters as [Monster, Monster];
  for (const one of monsters) one.species = { ...one.species, speed: 3, detection: 9 };
  boss.species = { ...boss.species, rank: 'boss' };
  const player = addPlayer(id, special, { x: HOME.x + 8, y: HOME.y });
  use(player);
  const { x } = monster;
  run(toTicks(SPECIALS[special].seconds) - 1);
  expect(monster.x).toBe(x);
  expect(boss.x).toBeGreaterThan(HOME.x);
  run(10);
  expect(monster.x).toBeGreaterThan(x);
});

test('the last star falls when the rain ends', () => {
  const { addPlayer, run, use, lost } = arena(1);
  const player = addPlayer('archer', 'stars');
  use(player);
  run(toTicks(2) - 2);
  const rain = 4 * damageOf(player, CLASS_ITEMS.archer.damage);
  expect(lost()[0]).toBeCloseTo(rain);
  run(1);
  expect(lost()[0]).toBeCloseTo(rain + damageOf(player, SPECIALS.stars.damage));
  run(40);
  expect(lost()[0]).toBeCloseTo(rain + damageOf(player, SPECIALS.stars.damage));
});

test('mist and a spring heal at once, and only the spring heals allies', () => {
  for (const [id, special, ally] of [
    ['shade', 'mist', 0],
    ['herbalist', 'spring', 0.15],
  ] as const) {
    const { addPlayer, use } = arena();
    const players = [addPlayer(id, special), addPlayer('warrior', null)];
    for (const player of players) player.hp = 10;
    use(players[0] as Player);
    const shares = players.map((player) => (player.hp - 10) / playerStats(player).hp);
    expect(shares[0]).toBeGreaterThanOrEqual(SPECIALS[special].share);
    expect(shares[0]).toBeLessThan(SPECIALS[special].share + 0.01);
    expect(shares[1]).toBeCloseTo(ally, 1);
  }
});

test('the evil eye makes monsters take more damage for a while', () => {
  const { monsters, addPlayer, run, use, lost } = arena(1);
  const shade = addPlayer('shade', 'likho');
  const mage = addPlayer('mage', null);
  use(shade);
  use(mage);
  expect(lost()[0]).toBeCloseTo(1.3 * damageOf(mage, CLASS_ITEMS.mage.explosion));
  run(toTicks(4));
  expect(monsters[0]?.exposed.ticks).toBe(0);
});

test('a flock hurts monsters without showing them the player', () => {
  const { monsters, addPlayer, use, lost } = arena(2);
  const shade = addPlayer('shade', 'flock');
  use(shade);
  expect(lost()[0]).toBeCloseTo(damageOf(shade, SPECIALS.flock.damage));
  expect(monsters[0]?.target).toBeNull();
});

test('hands of the dead slow monsters while the ground burns', () => {
  const { monsters, addPlayer, run, use } = arena(1, 3);
  use(addPlayer('mage', 'hands'));
  expect(monsters.map(({ pace }) => pace)).toEqual([0.5, 1]);
  run(toTicks(2));
  expect(monsters.map(({ pace }) => pace)).toEqual([1, 1]);
});

test('the skulls hunt around the spot and not around the user', () => {
  const { addPlayer, run, use, lost } = arena(0, 11);
  const mage = addPlayer('mage', 'skulls');
  use(mage, { x: HOME.x + 8, y: HOME.y });
  run(toTicks(2));
  expect(lost()).toEqual([0, expect.closeTo(2 * damageOf(mage, SPECIALS.skulls.damage))]);
});

test('poisonous smoke hurts all monsters nearby', () => {
  const { addPlayer, run, use, lost } = arena(0, 1, 2, 3, 4);
  const player = addPlayer('herbalist', 'poison');
  use(player);
  run(TICKS_PER_SECOND);
  const thorns = damageOf(player, CLASS_ITEMS.herbalist.thorns.damage);
  expect(lost().map((damage) => damage > thorns + 0.01)).toEqual([true, true, true, true, false]);
});

test('the parts of sets work around the user, wherever the item is aimed', () => {
  const spot = { x: HOME.x + 8, y: HOME.y };
  const slow = arena(2);
  slow.use(slow.addPlayer('archer', 'tide'), spot);
  expect(slow.monsters[0]?.pace).toBeCloseTo(0.5);

  const torn = arena(2);
  const mage = torn.addPlayer('mage', 'talons');
  torn.use(mage, spot);
  expect(torn.lost()[0]).toBeCloseTo(damageOf(mage, SPECIALS.talons.damage));

  const cursed = arena(2);
  const archer = cursed.addPlayer('archer', 'curse');
  cursed.use(archer, spot);
  cursed.run(toTicks(4));
  expect(cursed.lost()[0]).toBeCloseTo(2 * damageOf(archer, SPECIALS.curse.damage));
});

test('everyone nearby sees the special and whom it strikes', () => {
  const { instance, addPlayer, run, use } = arena(1);
  const player = addPlayer('warrior', 'thunder');
  const ally = addPlayer('mage', null);
  const far = addPlayer('mage', null, { x: HOME.x + 45, y: HOME.y });
  use(player);
  const effects = instance.effectsNear(ally).find(({ t }) => t === 'effects');
  // Allies get the usual look, because nothing strikes around them.
  expect(effects).toMatchObject({
    effects: [
      { player: player.id, special: 'thunder' },
      { player: ally.id, special: null },
    ],
  });
  let seen = 0;
  for (let tick = 0; tick < TICKS_PER_SECOND; tick++) {
    run(1);
    const strikes = strikesFor(instance, ally);
    if (strikes.length > 0)
      expect(strikes).toEqual([
        { t: 'strikes', special: 'thunder', spots: [{ x: HOME.x + 1, y: HOME.y }] },
      ]);
    seen += strikes.length;
    expect(strikesFor(instance, far)).toEqual([]);
  }
  expect(seen).toBe(1);
});

test('a user under a stronger horn still sees what the own horn adds', () => {
  const { instance, addPlayer, use } = arena();
  const [strong, weak] = [addPlayer('warrior', 'curse'), addPlayer('warrior', 'hounds')];
  use(strong);
  const { speed } = weak.item.boost;
  use(strong);
  use(weak);
  expect(weak.item.boost.speed).toBeGreaterThanOrEqual(speed);
  const effects = instance.effectsNear(weak).find(({ t }) => t === 'effects');
  expect(effects).toMatchObject({
    effects: expect.arrayContaining([
      expect.objectContaining({ player: weak.id, special: 'hounds' }),
    ]) as unknown,
  });
});

test('leaving the place ends the special', () => {
  const { instance, addPlayer, run, use, lost } = arena(1);
  const player = addPlayer('mage', 'curse');
  use(player);
  instance.players.delete(player);
  run(1);
  instance.players.add(player);
  run(toTicks(2));
  // The fire on the ground still burns, as it always has.
  const { explosion, damage } = CLASS_ITEMS.mage;
  expect(lost()[0]).toBeCloseTo(damageOf(player, explosion) + 2 * damageOf(player, damage));
});
