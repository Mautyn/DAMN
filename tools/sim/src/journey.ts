import {
  fits,
  ITEM_KINDS,
  MAX_LEVEL,
  MONSTERS,
  powerOf,
  REGENERATION,
  regenerationOf,
  ZONES,
  type ClassId,
  type Item,
  type MonsterKind,
} from '@damn/shared';
import { heal, playerStats, speedOf } from '../../../apps/server/src/combat.js';
import { createOutlands, OUTLANDS_SIZE } from '../../../apps/server/src/outlands.js';
import { collectPotions } from '../../../apps/server/src/potions.js';
import type { Skill } from './bot.js';
import { createPlayer, equip, fight, fightGroup, rest, withSeed } from './fight.js';
import { LEVELS } from './duels.js';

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

/** Someone to meet in the Outlands: a monster on its own, or the leader of a group with the rest. */
interface Encounter {
  kind: MonsterKind;
  isGroup: boolean;
}

/** The group that this leader belongs to. */
function groupOf(leader: MonsterKind) {
  const zone = ZONES.find(({ group }) => group?.leader === leader);
  if (!zone?.group) throw new Error('Not a leader');
  return zone.group;
}

/** Whom players of each level meet outside the lairs, and how far they walk, from the real map. */
function measureWorld() {
  const { monsters } = createOutlands();
  const centre = OUTLANDS_SIZE / 2;
  // The small ones come with their leader.
  const single = monsters.filter(({ kind, lair }) => !lair && MONSTERS[kind].rank !== 'minion');
  return LEVELS.map((level) => {
    const same = single.filter((monster) => monster.level === level);
    const mean = (values: number[]) =>
      values.reduce((sum, value) => sum + value, 0) / values.length;
    return {
      encounters: same.map(({ kind, group }): Encounter => ({
        kind,
        isGroup: group !== undefined,
      })),
      fromTown: mean(same.map(({ x, y }) => Math.hypot(x - centre, y - centre))),
      toNext: mean(
        same.map((a) =>
          Math.min(...single.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.y - b.y))),
        ),
      ),
    };
  });
}

/** The same for every journey. */
let measured: ReturnType<typeof measureWorld> | null = null;

interface Trip {
  /** The level at which the journey ends. */
  until?: number;
  skill?: Skill;
}

/** Returns what the character was like at the start of each level. Shorter if it gave up. */
export function travel(
  classId: ClassId,
  seed: number,
  { until = MAX_LEVEL, skill }: Trip = {},
): Milestone[] {
  const world = (measured ??= measureWorld());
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

    /** Heals, by waiting or in town, if less than this part of the HP is left. */
    const recover = (enough: number) => {
      const { hp } = playerStats(player);
      if (player.hp >= enough * hp) return;
      const { fromTown = 0 } = world[player.progress.level - 1] ?? {};
      const healing = REGENERATION * regenerationOf(player.equipment);
      const waiting = (HEALED - player.hp / hp) / healing;
      const visiting = TOWN + fromTown / speedOf(player);
      wait(Math.min(waiting, visiting));
      if (visiting < waiting) heal(player);
    };

    while (player.progress.level < until && now.total < GIVE_UP * 3600) {
      const { level } = player.progress;
      const { fromTown = 0, toNext = 0, encounters = [] } = world[level - 1] ?? {};
      const met = encounters[Math.floor(Math.random() * encounters.length)];
      if (!met) throw new Error('An empty zone');
      // Nobody starts a hard fight wounded.
      if (met.isGroup || MONSTERS[met.kind].rank === 'elite') recover(HEALED);
      const { result, seconds } = met.isGroup
        ? fightGroup(player, groupOf(met.kind), level, { skill })
        : fight(player, met.kind, level, { skill });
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
            item.kind !== 'elixir' &&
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

      recover(HURT);
      wait(toNext / speedOf(player));
    }
    return milestones;
  });
}
