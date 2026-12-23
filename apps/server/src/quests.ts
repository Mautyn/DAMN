import {
  coinsAt,
  countKill,
  gainXp,
  isByReeve,
  isQuestDone,
  Location,
  MAX_POTIONS,
  POTION_KINDS,
  POTIONS,
  QUEST_REWARDS,
  questOf,
  questsFor,
  xpToNext,
  type Kill,
} from '@damn/shared';
import { grantCoins } from './coins.js';
import { heal } from './combat.js';
import type { Instance, Player } from './world.js';

/** The daily missions of `@damn/shared`. They are a part of the progress, which saves them. */

/** Gives a player new missions when a new day has begun. What was not collected is gone. */
export function refreshQuests({ progress }: Player, today: string) {
  const { day, list } = progress.quests;
  // A mission can also disappear with a new version of the game.
  if (day === today && list.every(({ id }) => questOf(id))) return;
  progress.quests = questsFor(today, progress.level);
}

/** Counts a kill in which the player took part. */
export function countForQuests(player: Player, kill: Kill) {
  const { progress } = player;
  const before = progress.quests;
  progress.quests = countKill(before, kill);
  if (progress.quests.list.some((state, i) => state !== before.list[i] && isQuestDone(state)))
    player.mustSave = true;
}

/**
 * Pays for a finished mission, once. The reward is saved together with the note that it has been
 * paid, because both are a part of the progress.
 */
export function claimQuest(instance: Instance, player: Player, index: number) {
  const { progress } = player;
  const { quests } = progress;
  const state = quests.list[index];
  const quest = state && questOf(state.id);
  if (!quest || state.claimed || !isQuestDone(state)) return;
  if (instance.location !== Location.mootHall || !isByReeve(instance.map, player)) return;

  progress.quests = { ...quests, list: quests.list.with(index, { ...state, claimed: true }) };
  player.mustSave = true;
  const reward = QUEST_REWARDS[quest.grade];
  grantCoins(player, coinsAt(progress.level, reward.coins));
  for (const kind of POTION_KINDS) {
    const count = kind === 'health' ? 'healthPotions' : 'manaPotions';
    for (let i = 0; i < reward[count]; i++) {
      if (progress[count] < MAX_POTIONS) progress[count]++;
      // Far enough not to be picked up at once by the next step.
      else instance.drop(player, { x: player.x - 1.5 + i, y: player.y + 1.2 }, POTIONS[kind]);
    }
  }
  if (gainXp(progress, xpToNext(progress.level) * reward.xp) > 0) heal(player);
}
