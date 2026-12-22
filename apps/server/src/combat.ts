import {
  BOSS_XP,
  equippedStats,
  fireRate,
  FLOOD_DAMAGE,
  gainXp,
  healOnKillOf,
  Kind,
  MINIBOSS_XP,
  monsterDamage,
  monsterDefence,
  monsterXp,
  playerDamage,
  powerOf,
  reduceDamage,
  REGENERATION,
  regenerationOf,
  rewardShare,
  TICKS_PER_SECOND,
  type MonsterRank,
  type Volley,
} from '@damn/shared';
import { damageTaken } from './effects.js';
import type { Monster } from './monsters.js';
import type { Player } from './world.js';

/** Applies the formulas of `@damn/shared` to players and monsters in the world. */

export const playerStats = ({ class: classId, progress, equipment }: Player) =>
  equippedStats(classId, progress.level, equipment);

/** In tiles per second. */
export const speedOf = (player: Player) => playerStats(player).speed * player.item.boost.speed;

/** How many shots a player may fire per tick. */
export const shotsPerTick = (player: Player) =>
  (fireRate(player.weapon.rate, playerStats(player).dexterity) * player.item.boost.fireRate) /
  TICKS_PER_SECOND;

/** The damage of each projectile, before the defence of whoever it hits. */
export const damageOf = (shooter: Player | Monster, { damage }: Volley) =>
  shooter.kind === Kind.player
    ? playerDamage(damage, powerOf(shooter.equipment.weapon), playerStats(shooter).attack)
    : monsterDamage(damage, shooter.level);

/** Takes HP away. Returns whether the target has none left. */
export function hurt(target: Player | Monster, damage: number) {
  const isPlayer = target.kind === Kind.player;
  const defence = isPlayer ? playerStats(target).defence : monsterDefence(target.level);
  const share = isPlayer ? damageTaken(target) : 1;
  target.hp = Math.max(0, target.hp - reduceDamage(damage, defence) * share);
  // The HP of a player is only for that player to know.
  if (!isPlayer) target.health = target.hp / target.maxHp;
  return target.hp === 0;
}

/** Gives a player full HP. */
export function heal(player: Player) {
  player.hp = playerStats(player).hp;
}

/** Runs one tick of natural healing. */
export function regenerate(player: Player) {
  const { hp } = playerStats(player);
  const rate = REGENERATION * regenerationOf(player.equipment);
  player.hp = Math.min(hp, player.hp + (hp * rate) / TICKS_PER_SECOND);
}

/** Takes away the HP that one tick in deep water costs. Returns whether the player has none left. */
export function drown(player: Player) {
  const damage = (playerStats(player).hp * FLOOD_DAMAGE) / TICKS_PER_SECOND;
  player.hp = Math.max(0, player.hp - damage);
  return player.hp === 0;
}

/** How many regular monsters one is worth in XP. */
const WORTH: Record<MonsterRank, number> = {
  regular: 1,
  elite: 1,
  miniboss: MINIBOSS_XP,
  boss: BOSS_XP,
};

/** Gives a player the full, unshared XP for a monster. A new level also heals. */
export function rewardKill(player: Player, monster: Monster) {
  const { progress } = player;
  const { hp } = playerStats(player);
  player.hp = Math.min(hp, player.hp + hp * healOnKillOf(player.equipment));
  const worth = WORTH[monster.species.rank];
  const xp = worth * monsterXp(monster.level) * rewardShare(progress.level, monster.level);
  if (gainXp(progress, xp) === 0) return;
  heal(player);
  player.mustSave = true;
}
