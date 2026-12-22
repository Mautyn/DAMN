import {
  fireRate,
  gainXp,
  Kind,
  monsterDamage,
  monsterDefence,
  monsterXp,
  playerDamage,
  reduceDamage,
  REGENERATION,
  rewardShare,
  statsOf,
  TICKS_PER_SECOND,
  type Volley,
} from '@damn/shared';
import { damageTaken } from './effects.js';
import type { Monster } from './monsters.js';
import type { Player } from './world.js';

/** Applies the formulas of `@damn/shared` to players and monsters in the world. */

/** Weapons have no tiers until there is equipment. */
const TIER = 0;

export const playerStats = ({ class: classId, progress }: Player) =>
  statsOf(classId, progress.level);

/** In tiles per second. */
export const speedOf = (player: Player) => playerStats(player).speed * player.item.boost.speed;

/** How many shots a player may fire per tick. */
export const shotsPerTick = (player: Player) =>
  (fireRate(player.weapon.rate, playerStats(player).dexterity) * player.item.boost.fireRate) /
  TICKS_PER_SECOND;

/** The damage of each projectile, before the defence of whoever it hits. */
export const damageOf = (shooter: Player | Monster, { damage }: Volley) =>
  shooter.kind === Kind.player
    ? playerDamage(damage, TIER, playerStats(shooter).attack)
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
  player.hp = Math.min(hp, player.hp + (hp * REGENERATION) / TICKS_PER_SECOND);
}

/** Gives a player the full, unshared XP for a monster. A new level also heals. */
export function rewardKill(player: Player, monster: Monster) {
  const { progress } = player;
  const xp = monsterXp(monster.level) * rewardShare(progress.level, monster.level);
  if (gainXp(progress, xp) === 0) return;
  heal(player);
  player.mustSave = true;
}
