import {
  below,
  DUNGEONS,
  ELIXIR_LIMITS,
  ELIXIR_STATS,
  ITEM_KINDS,
  itemFor,
  MAX_TIER,
  Location,
  MAX_LEVEL,
  MAX_POTIONS,
  monsterLevelsAt,
  newProgress,
  OverflowStage,
  TileMap,
  topOf,
  typicalLevel,
  type ClassId,
  type CurseId,
  type Descent,
  type DungeonLocation,
  type Group,
  type Stats,
  type ZoneName,
} from '@damn/shared';
import { heal, playerStats } from '../../../apps/server/src/combat.js';
import { generateDungeon } from '../../../apps/server/src/dungeon.js';
import { isMiniboss, type Lair } from '../../../apps/server/src/lairs.js';
import { createOutlands } from '../../../apps/server/src/outlands.js';
import { nextWaypoint } from '../../../apps/server/src/route.js';
import { Instance, World, type Player } from '../../../apps/server/src/world.js';
import {
  battle,
  createPlayer,
  enter,
  equip,
  fightGroup,
  nextId,
  usualItems,
  withSeed,
  type Fight,
} from './fight.js';

/** Fights with many monsters at once: groups, whole lairs and the bosses of the dungeons. */

export interface Battle {
  level: number;
  /** The part of the fights won. */
  won: number;
  /** The mean length of the fights that were won, in seconds. */
  seconds: number;
  /** The mean HP lost, as a part of the full HP. Potions and healing can make it more than 1. */
  lost: number;
}

const FIGHTS = 20;
/** What someone who prepared for a hard fight carries of each kind of potion. */
const POTIONS = MAX_POTIONS / 2;

/** How well someone is equipped for the hardest dungeons, from the worst to the best. */
export const GEAR = {
  basic: { rarity: 'basic', elixirs: 0 },
  rare: { rarity: 'rare', elixirs: 0.5 },
  collector: { rarity: 'collector', elixirs: 1 },
} as const;
export type Gear = keyof typeof GEAR;

/** The best items of the highest tier, and this part of all elixirs. */
function equipBest(player: Player, gear: Exclude<Gear, 'basic'>) {
  const { rarity, elixirs } = GEAR[gear];
  equip(
    player,
    ITEM_KINDS.map((kind) => itemFor(player.class, kind, MAX_TIER, rarity)),
  );
  const drunk: Partial<Record<keyof Stats, number>> = {};
  for (const stat of ELIXIR_STATS)
    drunk[stat] = Math.round(ELIXIR_LIMITS[player.class][stat] * elixirs);
  player.elixirs = drunk;
}

/** A character of this level, with its usual items unless told otherwise. */
function prepare(classId: ClassId, level: number, potions = 0, gear: Gear = 'basic') {
  const player = createPlayer(classId, level);
  if (gear === 'basic') equip(player, usualItems(classId, level));
  else equipBest(player, gear);
  Object.assign(player.progress, { healthPotions: potions, manaPotions: potions });
  heal(player);
  return player;
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Sums up fights that were each started afresh. */
function repeat(level: number, seed: number, fights: number, run: (i: number) => Fight): Battle {
  const results = withSeed(seed, () => Array.from({ length: fights }, (_, i) => run(i)));
  const won = results.filter(({ result }) => result === 'won');
  return {
    level,
    won: won.length / fights,
    seconds: mean(won.map(({ seconds }) => seconds)),
    lost: mean(results.map(({ lost }) => lost)),
  };
}

/** Alone against a group, without potions. */
export const againstGroup = (classId: ClassId, group: Group, level: number, fights = FIGHTS) =>
  repeat(level, 100 * level, fights, () => {
    const player = prepare(classId, level);
    const { hp } = playerStats(player);
    const result = fightGroup(player, group, level);
    return { ...result, lost: result.lost / hp };
  });

/** A place in the yard of a lair from which there is a way inside. */
function beside({ left, top, width, height, chest }: Lair, map: Instance['map']) {
  for (;;) {
    const angle = Math.random() * 2 * Math.PI;
    const at = {
      x: Math.floor(left + width / 2 + Math.cos(angle) * (width / 2 + 3)) + 0.5,
      y: Math.floor(top + height / 2 + Math.sin(angle) * (height / 2 + 3)) + 0.7,
    };
    const isFree = !map.isSolid(Math.floor(at.x), Math.floor(at.y));
    if (isFree && nextWaypoint(map, at, { x: chest.x + 0.5, y: chest.y + 1.7 })) return at;
  }
}

/** Alone against the miniboss of a zone and its guards, in each lair of the zone in turn. */
export function againstLair(classId: ClassId, zone: ZoneName, fights = FIGHTS): Battle {
  const { map, lairs } = createOutlands();
  const own = lairs.filter((lair) => lair.zone === zone);
  const levelOf = (lair: Lair) => lair.spawns.find(isMiniboss)?.level ?? 1;
  return repeat(mean(own.map(levelOf)), 1000 + (own[0]?.left ?? 0), fights, (i) => {
    const lair = own[i % own.length] as Lair;
    const player = prepare(classId, levelOf(lair), POTIONS);
    const { hp } = playerStats(player);
    const instance = new Instance(nextId, map, lair.spawns);
    enter(instance, player, beside(lair, map));
    const isWon = () => ![...instance.monsters].some(({ home }) => isMiniboss(home));
    const result = battle(instance, { timeout: 300, isWon });
    return { ...result, lost: result.lost / hp };
  });
}

/**
 * Players of the highest level against the boss of a level below the Blacklands, on the way that
 * the first choices lead to. It is each time another one.
 */
export function againstDepth(
  classes: ClassId[],
  depth: number,
  fights = FIGHTS,
  gear?: Gear,
): Battle {
  return repeat(MAX_LEVEL, 100 + depth, fights, () => {
    const top = Location.bottom;
    let way: Descent & { location: DungeonLocation } = {
      location: top,
      ...(topOf(top) as Descent),
    };
    for (let i = 0; i < depth; i++) way = below(way.location, way)[0] ?? way;
    const { location, ...descent } = way;
    const plan = generateDungeon(location, Math.floor(Math.random() * 2 ** 32), descent);
    const spawns = plan.monsters.filter(({ isBoss }) => isBoss);
    const { map, start } = plan;
    const instance = new Instance(nextId, map, spawns, location, start, undefined, plan, descent);
    return fightBoss(instance, classes, MAX_LEVEL, gear, descent.curses);
  });
}

/** How far from the starting point the wells of a zone are tried, in tiles. */
const WELLS: Record<ZoneName, number> = {
  Meadows: 60,
  Deepwood: 130,
  Mire: 240,
  Cinderlands: 360,
  Blacklands: 520,
};

/** Players against a well that overflows, on open ground without anybody else. */
export function againstWell(classes: ClassId[], zone: ZoneName, fights = FIGHTS): Battle {
  const level = typicalLevel(monsterLevelsAt(WELLS[zone]));
  return repeat(level, 3000 + WELLS[zone], fights, () => {
    const map = new TileMap(1200, 200);
    const tile = { x: 600 + WELLS[zone], y: 100 };
    const instance = new Instance(nextId, map, []);
    const overflows = instance.allowOverflows();
    const team = classes.map((id) => prepare(id, level, POTIONS));
    const hp = mean(team.map((player) => playerStats(player).hp));
    team.forEach((player, i) => enter(instance, player, { x: tile.x - 9, y: tile.y + 2 * i }));
    overflows.open(tile);
    // The bot needs somebody to fight.
    while (instance.monsters.size === 0) instance.tick();
    const isWon = () => overflows.near(tile)?.stage === OverflowStage.chest;
    const result = battle(instance, { timeout: 300, isWon });
    return { ...result, lost: result.lost / hp };
  });
}

/** Players against the boss of a dungeon, who meet it with full HP. */
export function againstBoss(
  classes: ClassId[],
  location: DungeonLocation,
  fights = FIGHTS,
  gear?: Gear,
): Battle {
  const { level } = DUNGEONS[location];
  return repeat(level, 7 * location, fights, () => {
    const { instance, player: guide } = new World(location).join(newProgress(), 'mage');
    instance.players.delete(guide);
    return fightBoss(instance, classes, level, gear);
  });
}

/** A fight with the boss of this dungeon alone. */
function fightBoss(
  instance: Instance,
  classes: ClassId[],
  level: number,
  gear?: Gear,
  curses: readonly CurseId[] = [],
): Fight {
  const boss = [...instance.monsters].find(({ home }) => home.isBoss);
  if (!boss) throw new Error('No boss');
  for (const monster of instance.monsters) if (monster !== boss) instance.monsters.delete(monster);
  const team = classes.map((id) => ({ ...prepare(id, level, POTIONS, gear), curses }));
  const hp = mean(team.map((player) => playerStats(player).hp));
  team.forEach((player, i) => enter(instance, player, { x: boss.x - 3 + 2 * i, y: boss.y + 5 }));
  const isWon = () => !instance.monsters.has(boss);
  const result = battle(instance, { timeout: 400, isWon });
  return { ...result, lost: result.lost / hp };
}
