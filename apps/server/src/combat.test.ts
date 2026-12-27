import {
  HITS_TO_HEAL,
  ITEM_KINDS,
  itemFor,
  Kind,
  Location,
  MAX_LEVEL,
  MONSTERS,
  monsterDamage,
  monsterDefence,
  monsterHp,
  newProgress,
  playerDamage,
  reduceDamage,
  statsOf,
  TICKS_PER_SECOND,
  TileMap,
  WEAPONS,
  xpToNext,
  type ClassId,
  type SetId,
} from '@damn/shared';
import { afterEach, expect, test, vi } from 'vitest';
import { COMBAT_TICKS, heal, playerStats, rewardKill, shotsPerTick } from './combat.js';
import { carry } from './items.js';
import { RESPAWN_TICKS, type Monster } from './monsters.js';
import { startTeleport } from './travel.js';
import { Instance, World } from './world.js';

afterEach(() => vi.restoreAllMocks());

const HOME = { x: 50, y: 20, level: 1, kind: Kind.drowner };

/** A monster of this level that stands still and never attacks, far from the starting point. */
function arena(level = 1) {
  let id = 0;
  const instance = new Instance(() => ++id, new TileMap(100, 100), [{ ...HOME, level }]);
  const [monster] = instance.monsters as unknown as Iterable<Monster>;
  if (!monster) throw new Error('No monster');
  monster.species = { ...monster.species, speed: 0, detection: 0, pattern: [] };
  // A hurt monster that has rested goes home and heals, in the middle of a test if unlucky.
  monster.rest = Infinity;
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
  // It has already warned.
  monster.isWindingUp = true;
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
    ['welldigger', 1, 5],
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

test('a dead player does nothing until the move to town, and keeps the level', () => {
  const world = new World();
  // Monsters of the first level barely scratch.
  const fight = arena(5);
  const { instance, run } = fight;
  const player = fight.addPlayer();
  Object.assign(player.progress, { xp: 30, points: 50 });
  player.hp = 1;
  shootAt(fight, player);
  const { x, y } = player;
  expect(player).toMatchObject({ isDead: true, hp: 0 });
  instance.queueStep(player, { x: 1, y: 0 });
  instance.queueShot(player, 0);
  run(1);
  expect(player).toMatchObject({ x, y, hp: 0 });
  expect(instance.projectiles.size).toBe(0);

  const town = world.travel(instance, player, { to: Location.town });
  expect(town.location).toBe(Location.town);
  expect(player).toMatchObject({ isDead: false, hp: 150, queue: [], shots: [], mustSave: true });
  const { nemesis } = player.progress;
  const progress = { xp: 30, points: 45, luck: 90, deaths: 1, nemesis };
  expect(player.progress).toEqual({ ...newProgress(), ...progress });
  expect(player.death).toEqual({
    killer: { kind: Kind.drowner, level: 5 },
    lost: { points: 5, luck: 10 },
    left: { points: 45, luck: 90 },
    nemesis: { name: nemesis?.name, kills: 1 },
  });
  run(1);
  expect(fight.monster.target).toBeNull();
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
  let sent = 0;
  for (let i = 0; i < TICKS_PER_SECOND && !player.isDead; i++) {
    if (player.queue.length === 0)
      for (let j = 0; j < 4; j++, sent++) instance.queueStep(player, { x: 0, y: 0 });
    run(1);
  }
  expect(player.isDead).toBe(true);
  expect(player.queue).toEqual([]);
  expect(player.steps).toBe(sent);
});

test('a player counts as fighting while chased and for a while after the last hit', () => {
  const { instance, monster, addPlayer, run } = arena();
  const [chased, shooter, watcher] = [addPlayer(), addPlayer(), addPlayer()];
  run(1);
  expect(chased.combat).toBe(0);
  Object.assign(monster, { target: chased, state: 'chase' });
  monster.species = { ...monster.species, detection: 8 };
  run(1);
  expect(chased.combat).toBe(COMBAT_TICKS);
  expect(watcher.combat).toBe(0);

  monster.hp = monster.maxHp = 1000;
  instance.queueShot(shooter, 0);
  run(TICKS_PER_SECOND);
  expect(shooter.combat).toBeGreaterThan(0);
  instance.monsters.delete(monster);
  run(COMBAT_TICKS);
  expect([chased, shooter].map(({ combat }) => combat)).toEqual([0, 0]);
});

test('death stops the teleport to town', () => {
  const fight = arena(5);
  const player = fight.addPlayer();
  startTeleport(fight.instance, player);
  player.hp = 1;
  shootAt(fight, player);
  expect(player.isDead).toBe(true);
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

test('a monster forgets who hurt it once it has healed at home', () => {
  const { instance, monster, addPlayer, run } = arena();
  const [first, second] = [addPlayer(), addPlayer()];
  instance.queueShot(first, 0);
  run(TICKS_PER_SECOND);
  expect(monster.attackers).toContain(first);
  monster.target = null;
  monster.state = 'return';
  run(TICKS_PER_SECOND);
  expect(monster.attackers).toContain(first);
  run(60 * TICKS_PER_SECOND);
  expect(monster).toMatchObject({ hp: monster.maxHp, health: 1 });
  expect(monster.attackers.size).toBe(0);
  monster.hp = 1;
  instance.queueShot(second, 0);
  run(TICKS_PER_SECOND);
  expect([first, second].map(({ progress }) => progress.xp)).toEqual([0, 15]);
});

test('elites, leaders and mighty monsters give more XP than a regular monster, and minions less', () => {
  const earned = (['regular', 'leader', 'minion', 'elite', 'mighty'] as const).map((rank) => {
    const { instance, monster, addPlayer, run } = arena(1);
    const player = addPlayer('warrior', 5);
    monster.species = { ...monster.species, rank, hp: 280 };
    monster.hp = 1;
    instance.queueShot(player, 0);
    run(TICKS_PER_SECOND);
    return player.progress.xp;
  });
  expect(earned).toEqual([15, 45, 6, 60, 26]);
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
  expect(instance.snapshot(player)).toMatchObject({ level: 2, xp: 14, hp: 178, maxHp: 178 });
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
  expect(paceAt(1).distance).toBeCloseTo(7.5 / TICKS_PER_SECOND);
  expect(paceAt(MAX_LEVEL).distance).toBeCloseTo(10.2 / TICKS_PER_SECOND);
  expect(paceAt(MAX_LEVEL).shots).toBeGreaterThan(paceAt(1).shots);
});

const equip = (player: Player, ...items: (ReturnType<typeof itemFor> | null)[]) =>
  carry(
    player,
    items.map((item) => item && { id: item.id, item }),
  );

test('everyone who hurt a monster gets their own loot, and nobody else does', () => {
  const { instance, monster, addPlayer, run } = arena(20);
  const [mage, archer, watcher] = [addPlayer('mage'), addPlayer('archer'), addPlayer()];
  for (const player of [mage, archer]) monster.attackers.add(player);
  monster.species = { ...monster.species, rank: 'boss' };
  monster.hp = monster.maxHp = 1;
  // Always the first kind of item, a tier better than usual, and a rare one, both also for another class, and a potion.
  vi.spyOn(Math, 'random').mockReturnValue(0);
  instance.queueShot(mage, 0);
  run(TICKS_PER_SECOND);
  const loot = (player: Player) => player.drops.map(({ item }) => item.id);
  expect(loot(mage)).toEqual([
    'staff-7',
    'sword-7',
    'rare-staff-6',
    'rare-sword-6',
    'potion-health',
  ]);
  expect(loot(archer)).toEqual(['bow-7', 'sword-7', 'rare-bow-6', 'rare-sword-6', 'potion-health']);
  expect(loot(watcher)).toEqual([]);
  // All items share a bag, and the potion lies next to it.
  const { x, y } = monster;
  expect(mage.drops.slice(0, 4).map((drop) => [drop.x, drop.y])).toEqual(Array(4).fill([x, y]));
  expect(mage.drops[4]).toMatchObject({ x: x - 0.6, y });
  run(121 * TICKS_PER_SECOND);
  expect(loot(mage)).toEqual([]);
});

test('a boss counts once for everyone who hurt it', () => {
  const { monster, addPlayer } = arena(20);
  const player = addPlayer();
  rewardKill(player, monster);
  expect(player.progress.bosses).toEqual([]);
  monster.species = { ...monster.species, rank: 'boss' };
  rewardKill(player, monster);
  rewardKill(player, monster);
  expect(player.progress.bosses).toEqual([monster.kind]);
});

test('a better weapon hits harder', () => {
  const { instance, monster, addPlayer, run } = arena();
  const player = addPlayer('herbalist');
  equip(player, itemFor('herbalist', 'weapon', 5, 'basic'));
  monster.hp = monster.maxHp = 1000;
  instance.queueShot(player, 0);
  run(TICKS_PER_SECOND);
  const damage = playerDamage(WEAPONS.herbalist.damage, 5, statsOf('herbalist', 1).attack);
  expect(monster.hp).toBeCloseTo(1000 - reduceDamage(damage, monsterDefence(1)));
});

test('armour protects, a ring adds health, and rare ones also heal', () => {
  const fight = arena();
  const player = fight.addPlayer('mage');
  const armour = itemFor('mage', 'armour', 3, 'rare');
  equip(player, null, null, armour, itemFor('mage', 'ring', 3, 'rare'));
  const { hp, defence } = playerStats(player);
  expect({ hp, defence }).toEqual({ hp: 90 + 111, defence: 1 + 18 });
  expect(fight.instance.snapshot(player).maxHp).toBe(201);

  player.hp = 50;
  fight.run(TICKS_PER_SECOND);
  expect(player.hp).toBeCloseTo(50 + hp * 0.03);
  const before = player.hp;
  fight.monster.hp = 1;
  fight.instance.queueShot(player, 0);
  fight.run(10);
  expect(fight.instance.monsters.size).toBe(0);
  expect(player.hp).toBeCloseTo(before + hp * 0.05 + (hp * 0.03) / 2);

  // Taking the ring off takes its health away.
  player.hp = hp;
  equip(player);
  fight.run(1);
  expect(player.hp).toBe(90);
});

/** Dresses a player in plain items, this many of which count as parts of a set. */
function wear(player: Player, set: SetId, count: number) {
  const items = ITEM_KINDS.map((kind, i) => {
    const item = itemFor(player.class, kind, 0, 'basic');
    return { id: kind, item: i < count ? { ...item, set } : item };
  });
  carry(player, items);
}

test('a bonus of a set ends as soon as a part is taken off', () => {
  const { instance, addPlayer, run } = arena();
  const player = addPlayer();
  wear(player, 'crown', 1);
  const { hp } = playerStats(player);
  wear(player, 'crown', 2);
  heal(player);
  expect(player.hp).toBe(Math.round(hp * 1.2));
  wear(player, 'crown', 1);
  run(1);
  expect(player.hp).toBe(hp);
  expect(instance.snapshot(player)).toMatchObject({ hp, maxHp: hp });

  const usual = shotsPerTick(player);
  wear(player, 'talons', 2);
  expect(shotsPerTick(player)).toBeCloseTo(usual * 1.2);
  wear(player, 'talons', 1);
  expect(shotsPerTick(player)).toBe(usual);
});

test('with all talons every 10th hit heals, and hits without them do not count', () => {
  const { instance, monster, addPlayer, run } = arena();
  const player = addPlayer();
  monster.hp = monster.maxHp = 100_000;
  const { hp } = playerStats(player);
  /** Hits the monster this many times and returns the HP gained, apart from natural healing. */
  const gain = (hits: number) => {
    let gained = 0;
    for (let i = 0; i < hits; i++) {
      player.hp = 1;
      player.charge = 1;
      instance.queueShot(player, 0);
      run(TICKS_PER_SECOND / 2);
      gained += player.hp - 1 > hp * 0.02 ? 1 : 0;
    }
    return gained;
  };
  wear(player, 'talons', 3);
  expect(gain(HITS_TO_HEAL)).toBe(0);
  wear(player, 'talons', 4);
  expect(gain(HITS_TO_HEAL - 1)).toBe(0);
  expect(gain(1)).toBe(1);
  expect(gain(HITS_TO_HEAL)).toBe(1);
});

test('the curse adds damage, and with all parts a kill restores mana', () => {
  const damageWith = (count: number) => {
    const { instance, monster, addPlayer, run } = arena();
    const player = addPlayer();
    wear(player, 'curse', count);
    monster.hp = monster.maxHp = 100_000;
    instance.queueShot(player, 0);
    run(TICKS_PER_SECOND);
    return monster.maxHp - monster.hp + monsterDefence(1);
  };
  expect(damageWith(2)).toBeCloseTo(damageWith(1) * 1.2);

  const manaAfterKill = (count: number) => {
    const { instance, monster, addPlayer, run } = arena();
    const player = addPlayer();
    wear(player, 'curse', count);
    player.mana = 0;
    monster.hp = 0.1;
    instance.queueShot(player, 0);
    run(TICKS_PER_SECOND);
    expect(instance.monsters.size).toBe(0);
    return player.mana;
  };
  const { mana } = statsOf('warrior', 1);
  expect(manaAfterKill(4) - manaAfterKill(3)).toBeCloseTo(mana * 0.15);
});

test('everyone who hurt a monster gets points, and equipped items add to them', () => {
  const { instance, monster, addPlayer, run } = arena(4);
  const [plain, dressed, watcher] = [addPlayer(), addPlayer(), addPlayer()];
  dressed.equipment = { ring: itemFor('warrior', 'ring', 5, 'rare') };
  for (const player of [plain, dressed]) instance.queueShot(player, 0);
  monster.hp = monster.maxHp = 1000;
  run(TICKS_PER_SECOND);
  monster.hp = 1;
  instance.queueShot(plain, 0);
  run(TICKS_PER_SECOND);
  expect(instance.monsters.size).toBe(0);
  expect(plain.progress.points).toBe(8);
  // 2% for tier 5 and 5% for a rare item.
  expect(dressed.progress.points).toBeCloseTo(8 * 1.07);
  expect(watcher.progress.points).toBe(0);
});

test('a far too weak monster gives few points, also on the highest level', () => {
  const { instance, monster, addPlayer, run } = arena(1);
  const player = addPlayer('archer', MAX_LEVEL);
  monster.hp = 1;
  instance.queueShot(player, 0);
  run(TICKS_PER_SECOND);
  expect(player.progress.points).toBeCloseTo(0.1);
});
