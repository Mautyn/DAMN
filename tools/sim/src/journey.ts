import {
  fits,
  ITEM_KINDS,
  MAX_LEVEL,
  powerOf,
  REGENERATION,
  regenerationOf,
  type ClassId,
  type Item,
} from '@damn/shared';
import { heal, playerStats, speedOf } from '../../../apps/server/src/combat.js';
import { createOutlands, OUTLANDS_SIZE } from '../../../apps/server/src/outlands.js';
import { collectPotions } from '../../../apps/server/src/potions.js';
import { createPlayer, equip, fight, rest, withSeed } from './fight.js';
import { LEVELS, zoneOf } from './duels.js';

/** The whole way of one character from level 1 to the highest, alone and with only what it finds. */

/** Below this part of its HP a player stops to heal. */
const HURT = 0.5;
/** Up to this part of its HP a player heals by waiting. A visit in town heals completely. */
const HEALED = 0.9;
/** Seconds that a visit in town takes, besides the way back. */
const TOWN = 8;
/** Whoever has not finished after this many hours never will. */
const GIVE_UP = 40;

export interface Milestone {
  /** The level just reached. */
  level: number;
  /** Seconds spent fighting so far, also in the fights that were lost. */
  combat: number;
  /** Seconds of everything: fighting, walking, healing and coming back after death. */
  total: number;
  kills: number;
  deaths: number;
  /** The mean tier of the four equipped items. An empty slot counts as 0. */
  tier: number;
}

/** How far players of each level have to walk, from the real map. */
function measureWorld() {
  const { monsters } = createOutlands();
  const centre = OUTLANDS_SIZE / 2;
  return LEVELS.map((level) => {
    const same = monsters.filter((monster) => monster.level === level);
    const mean = (values: number[]) =>
      values.reduce((sum, value) => sum + value, 0) / values.length;
    return {
      fromTown: mean(same.map(({ x, y }) => Math.hypot(x - centre, y - centre))),
      toNext: mean(
        same.map((a) =>
          Math.min(...monsters.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.y - b.y))),
        ),
      ),
    };
  });
}

/** Returns what the character was like at the start of each level. Shorter if it gave up. */
export function travel(classId: ClassId, seed: number): Milestone[] {
  const world = measureWorld();
  return withSeed(seed, () => {
    const player = createPlayer(classId);
    let items: (Item | null)[] = ITEM_KINDS.map((kind) => player.equipment[kind] ?? null);
    equip(player, items);
    player.hp = playerStats(player).hp;
    const now: Milestone = { level: 1, combat: 0, total: 0, kills: 0, deaths: 0, tier: 0 };
    const milestones: Milestone[] = [{ ...now }];
    const wait = (seconds: number) => {
      now.total += seconds;
      const { hp } = playerStats(player);
      const healing = REGENERATION * regenerationOf(player.equipment);
      player.hp = Math.min(hp, player.hp + hp * healing * seconds);
      rest(player, seconds);
    };

    while (player.progress.level < MAX_LEVEL && now.total < GIVE_UP * 3600) {
      const { level } = player.progress;
      const { monsters } = zoneOf(level);
      const { fromTown = 0, toNext = 0 } = world[level - 1] ?? {};
      const kind = monsters[Math.floor(Math.random() * monsters.length)];
      if (kind === undefined) throw new Error('An empty zone');
      const { result, seconds } = fight(player, kind, level);
      now.combat += seconds;
      now.total += seconds;
      const wayBack = fromTown / speedOf(player);
      if (result === 'died') {
        now.deaths++;
        wait(wayBack);
        continue;
      }
      if (result === 'won') {
        now.kills++;
        // Whoever wins also walks over the potions.
        for (const drop of player.drops) Object.assign(drop, { x: player.x, y: player.y });
        collectPotions(player);
        for (const { item } of player.drops)
          items = items.map((worn, i) =>
            item.kind !== 'potion' &&
            fits(item, i, classId) &&
            (!worn || powerOf(item) > powerOf(worn))
              ? item
              : worn,
          );
        equip(player, items);
      }
      while (now.level < player.progress.level) {
        now.level++;
        now.tier = items.reduce((sum, item) => sum + powerOf(item ?? undefined), 0) / items.length;
        milestones.push({ ...now });
      }

      const { hp } = playerStats(player);
      if (player.hp < HURT * hp) {
        const healing = REGENERATION * regenerationOf(player.equipment);
        const waiting = (HEALED - player.hp / hp) / healing;
        const visiting = TOWN + wayBack;
        wait(Math.min(waiting, visiting));
        if (visiting < waiting) heal(player);
      }
      wait(toNext / speedOf(player));
    }
    return milestones;
  });
}
