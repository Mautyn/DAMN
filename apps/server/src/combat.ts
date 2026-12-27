import {
  CURSED_SHARE,
  damageOfEquipment,
  equippedStats,
  fireRate,
  fireRateOf,
  FLOOD_DAMAGE,
  FRAILTY,
  gainXp,
  healingUnder,
  healOnHitsOf,
  healOnKillOf,
  HITS_TO_HEAL,
  Kind,
  manaOnKillOf,
  MANA_REGENERATION,
  monsterDamage,
  monsterDefence,
  monsterXp,
  nemesisDamage,
  playerDamage,
  powerOf,
  reduceDamage,
  REGENERATION,
  regainLuck,
  regenerationOf,
  monsterPoints,
  pointsBonus,
  rewardShare,
  rollCoins,
  TICKS_PER_SECOND,
  xpShare,
  type Volley,
} from '@damn/shared';
import { grantCoins } from './coins.js';
import { itemFireRate, itemSpeed } from './effects.js';
import { damageTakenBy, leastHp, rankOf, type Monster } from './monsters.js';
import { countKill, streakOf } from './streak.js';
import type { Player } from './world.js';

/** Applies the formulas of `@damn/shared` to players and monsters in the world. */

export const playerStats = ({ class: classId, progress, equipment, elixirs }: Player) =>
  equippedStats(classId, progress.level, equipment, elixirs);

/** In tiles per second. */
export const speedOf = (player: Player) => playerStats(player).speed * itemSpeed(player);

/** How many shots a player may fire per tick. */
export const shotsPerTick = (player: Player) =>
  (fireRate(player.weapon.rate, playerStats(player).dexterity) *
    fireRateOf(player.equipment) *
    itemFireRate(player)) /
  TICKS_PER_SECOND;

/** The damage of something with this base and tier that a player uses. */
export const damageBy = (player: Player, base: number, tier: number) =>
  playerDamage(base, tier, playerStats(player).attack) * damageOfEquipment(player.equipment);

/** The damage of each projectile, before the defence of whoever it hits. */
export const damageOf = (shooter: Player | Monster, { damage }: Volley) =>
  shooter.kind === Kind.player
    ? damageBy(shooter, damage, powerOf(shooter.equipment.weapon))
    : monsterDamage(damage, shooter.level, rankOf(shooter), shooter.home.isInDungeon) *
      (shooter.crown ? nemesisDamage(shooter.crown.kills) : 1);

/** How long a player counts as fighting after the last hit on either side. */
export const COMBAT_TICKS = 5 * TICKS_PER_SECOND;

/**
 * Whether nobody plays this character and nothing was fighting it. It only waits for its player, so
 * monsters leave it alone.
 */
export const isWaiting = ({ isAway, combat }: Player) => isAway && combat === 0;

/** Takes HP away. Returns whether the target has none left. */
export function hurt(target: Player | Monster, damage: number) {
  const isPlayer = target.kind === Kind.player;
  if (isPlayer) target.combat = COMBAT_TICKS;
  if (isPlayer && target.isImmortal) return false;
  const defence = isPlayer ? playerStats(target).defence : monsterDefence(target.level);
  const share = isPlayer
    ? target.curses.includes('frailty')
      ? FRAILTY
      : 1
    : damageTakenBy(target);
  const least = isPlayer ? 0 : Math.min(target.hp, leastHp(target));
  target.hp = Math.max(least, target.hp - reduceDamage(damage, defence) * share);
  // The HP of a player is only for that player to know.
  if (!isPlayer) target.health = target.hp / target.maxHp;
  return target.hp === 0;
}

/** Gives a player full HP and mana. */
export function heal(player: Player) {
  const { hp, mana } = playerStats(player);
  player.hp = hp;
  player.mana = mana;
}

/** Runs one tick of regaining HP and mana. */
export function regenerate(player: Player) {
  const { hp, mana } = playerStats(player);
  const { curses } = player;
  const rate = curses.includes('open-wounds') ? 0 : REGENERATION * regenerationOf(player.equipment);
  const manaRate = MANA_REGENERATION * (curses.includes('silence') ? CURSED_SHARE : 1);
  player.hp = Math.min(hp, player.hp + (hp * rate) / TICKS_PER_SECOND);
  player.mana = Math.min(mana, player.mana + (mana * manaRate) / TICKS_PER_SECOND);
}

/**
 * Takes away what one tick costs that takes this part of the full HP each second. Returns whether
 * the player has none left.
 */
export function wither(player: Player, share: number) {
  player.combat = COMBAT_TICKS;
  if (player.isImmortal) return false;
  const damage = (playerStats(player).hp * share) / TICKS_PER_SECOND;
  player.hp = Math.max(0, player.hp - damage);
  return player.hp === 0;
}

/** Takes away the HP that one tick in deep water costs. Returns whether the player has none left. */
export const drown = (player: Player) => wither(player, FLOOD_DAMAGE);

/** Counts a hit of a player on a monster, for the bonus that heals every few hits. */
export function countHit(player: Player) {
  const share = healOnHitsOf(player.equipment);
  // Without the bonus nothing is saved up for later.
  player.hits = share > 0 ? player.hits + 1 : 0;
  if (player.hits < HITS_TO_HEAL) return;
  player.hits = 0;
  restore(player, share);
}

/** Gives back these parts of the full HP and mana. The dead get nothing. */
function restore(player: Player, health: number, power = 0) {
  if (player.isDead) return;
  const { hp, mana } = playerStats(player);
  player.hp = Math.min(hp, player.hp + hp * health * healingUnder(player.curses));
  player.mana = Math.min(mana, player.mana + mana * power);
}

/** Gives a player the full, unshared XP, points and coins for a monster, and luck for a boss. */
export function rewardKill(player: Player, monster: Monster) {
  const { progress, equipment } = player;
  restore(player, healOnKillOf(equipment), manaOnKillOf(equipment));
  if (monster.species.rank === 'boss') {
    regainLuck(progress);
    // A new list, because a save may still be waiting with the old one.
    if (!progress.bosses.includes(monster.kind))
      progress.bosses = [...progress.bosses, monster.kind];
    player.mustSave = true;
  }
  const share = rewardShare(progress.level, monster.level);
  progress.points +=
    monsterPoints(monster.level, monster.species.rank) * share * (1 + pointsBonus(equipment));
  grantCoins(player, rollCoins({ rank: monster.species.rank, level: monster.level }, share));
  countKill(player);
  const xp = monsterXp(monster.level) * xpShare(monster.species) * share * streakOf(player).xp;
  // A new level heals.
  if (gainXp(progress, xp) === 0) return;
  heal(player);
  player.mustSave = true;
}
