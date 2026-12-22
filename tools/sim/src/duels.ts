import {
  fireRate,
  ITEM_KINDS,
  itemFor,
  levelsIn,
  MAX_LEVEL,
  MAX_TIER,
  typicalLevel,
  monsterDamage,
  monsterDefence,
  monsterHp,
  neighboursOf,
  playerDamage,
  powerOf,
  reduceDamage,
  ZONES,
  type ClassId,
  type Item,
  type MonsterKind,
  type Zone,
} from '@damn/shared';
import { playerStats } from '../../../apps/server/src/combat.js';
import type { Player } from '../../../apps/server/src/world.js';
import { createPlayer, equip, fight, rest, usualItems, usualTier, withSeed } from './fight.js';

/** Fights of every class with every monster, each started with full HP. */

export const LEVELS = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1);
const FIGHTS = 20;
/** The way from one monster to the next, in seconds. */
const PAUSE = 3;

/** The zone where most monsters of this level live. */
export const zoneOf = (level: number): Zone =>
  ZONES.findLast(({ levels }) => level >= typicalLevel(levels)) ?? ZONES[0];

/** The regular monsters that a player can meet on this level, also those far from their zone. */
export const regularsOn = (level: number): MonsterKind[] => [
  ...new Set(
    ZONES.filter((zone) => level >= levelsIn(zone).min && level <= levelsIn(zone).max).flatMap(
      (zone) => [...zone.monsters, ...neighboursOf(zone)],
    ),
  ),
];

export interface Duel {
  kind: MonsterKind;
  level: number;
  /** The part of the fights won. */
  won: number;
  /** The mean length of the fights that were won, in seconds. */
  seconds: number;
  /** The mean part of the full HP that a fight costs. */
  lost: number;
}

/** Fights the same monster many times. */
export function duel(
  classId: ClassId,
  kind: MonsterKind,
  level: number,
  { items = usualItems(classId, level), usesItem = true, fights = FIGHTS } = {},
): Duel {
  return withSeed(level * 1000 + kind, () => {
    const player = createPlayer(classId, level);
    equip(player, items);
    if (!usesItem) player.item.cooldown = Infinity;
    let won = 0;
    let seconds = 0;
    let lost = 0;
    for (let i = 0; i < fights; i++) {
      // Without potions, which only delay the end.
      player.progress = { ...player.progress, level, xp: 0, healthPotions: 0, manaPotions: 0 };
      const { hp } = playerStats(player);
      player.hp = hp;
      const result = fight(player, kind, level);
      rest(player, PAUSE);
      lost += result.lost / hp;
      if (result.result !== 'won') continue;
      won++;
      seconds += result.seconds;
    }
    return { kind, level, won: won / fights, seconds: seconds / won, lost: lost / fights };
  });
}

/** What follows from the formulas alone, when nobody misses or dodges. */
export interface OnPaper {
  level: number;
  /** To kill a regular monster with the usual 70 designed HP. */
  secondsToKill: number;
  /** Of the usual monster, with 12 damage on level 1. */
  hitsToDie: number;
}

export function onPaper(classId: ClassId, level: number): OnPaper {
  const player = createPlayer(classId, level);
  equip(player, usualItems(classId, level));
  const { attack, dexterity, defence, hp } = playerStats(player);
  const { damage, projectiles, rate } = player.weapon;
  const hit = reduceDamage(playerDamage(damage, usualTier(level), attack), monsterDefence(level));
  return {
    level,
    secondsToKill: monsterHp(70, level) / (hit * projectiles) / fireRate(rate, dexterity),
    hitsToDie: Math.ceil(hp / reduceDamage(monsterDamage(12, level), defence)),
  };
}

export interface Comparison {
  /** How many times longer fights are without the class item. */
  withoutItem: number;
  /** How many times more HP they cost without it. */
  lostWithoutItem: number;
  /** The damage per second of the rare weapon against a basic one that counts as the same tier. */
  rareWeapon: number;
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

const damagePerSecond = (player: Player, level: number) => {
  const { attack, dexterity } = playerStats(player);
  const { damage, projectiles, rate } = player.weapon;
  const hit = playerDamage(damage, powerOf(player.equipment.weapon), attack);
  return projectiles * reduceDamage(hit, monsterDefence(level)) * fireRate(rate, dexterity);
};

/** What the class item and the rare weapon are worth. */
export function compare(classId: ClassId): Comparison {
  const level = MAX_LEVEL;
  const { monsters } = zoneOf(level);
  const run = (usesItem: boolean) =>
    monsters.map((kind) => duel(classId, kind, level, { usesItem, fights: 60 }));
  // Only what can be beaten in both ways can be compared.
  const without = run(false);
  const pairs = run(true).flatMap((used, i) => {
    const unused = without[i];
    return unused && used.won > 0 && unused.won > 0 ? [{ used, unused }] : [];
  });
  const withWeapon = (weapon: Item) => {
    const player = createPlayer(classId, level);
    equip(
      player,
      ITEM_KINDS.map((kind) => (kind === 'weapon' ? weapon : null)),
    );
    return damagePerSecond(player, level);
  };
  // Nothing basic is as strong as a rare weapon of the highest tier.
  const tier = MAX_TIER - 1;
  return {
    withoutItem:
      mean(pairs.map(({ unused }) => unused.seconds)) / mean(pairs.map(({ used }) => used.seconds)),
    lostWithoutItem:
      mean(pairs.map(({ unused }) => unused.lost)) / mean(pairs.map(({ used }) => used.lost)),
    rareWeapon:
      withWeapon(itemFor(classId, 'weapon', tier, 'rare')) /
      withWeapon(itemFor(classId, 'weapon', tier + 1, 'basic')),
  };
}
