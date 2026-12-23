import {
  CLASS_ITEMS,
  makesWave,
  specialOf,
  strengthen,
  TICKS_PER_SECOND,
  toTicks,
  WAVE,
  type ClassId,
  type EffectState,
  type ServerMessage,
  type SpecialId,
  type Vector,
} from '@damn/shared';
import { afflictedSpeed } from './afflictions.js';
import { damageBy, playerStats } from './combat.js';
import { expose, hold, lose, lure, push, type Monster } from './monsters.js';
import { streakOf } from './streak.js';
import type { Player } from './world.js';

/** What the class items of `@damn/shared` do to players and monsters in the world. */

/** The class item of a player and what the items of others do to that player. */
export interface ItemState {
  tier: number;
  /** Ticks until the effect ends. */
  active: number;
  /** Ticks until the item can be used again, maybe before the effect ends. */
  cooldown: number;
  /** Where to use the item in this tick. */
  wanted: Vector | null;
  /** The share added to the damage of the next attack. */
  ambush: number;
  /** Multipliers of the stats, for this many ticks. */
  boost: { ticks: number; speed: number; fireRate: number };
  /** The multiplier of speed from a special. It does not add up with that of a horn. */
  haste: { ticks: number; speed: number };
  /** What the client already knows, to send only changes. */
  told: { effects: string; status: string; rite: string; afflictions: string };
}

const NO_BOOST = { ticks: 0, speed: 1, fireRate: 1 };
const NO_HASTE = { ticks: 0, speed: 1 };
const toldNothing = () => ({ effects: '', status: '', rite: '', afflictions: '' });

export const createItemState = (): ItemState => ({
  tier: 0,
  active: 0,
  cooldown: 0,
  wanted: null,
  ambush: 0,
  boost: NO_BOOST,
  haste: NO_HASTE,
  told: toldNothing(),
});

const isUsing = ({ class: classId, item }: Player, wanted: ClassId) =>
  classId === wanted && item.active > 0;

/** Whether monsters cannot see this player. */
export const isHidden = (player: Player) => isUsing(player, 'shade');

/** The part of the damage of a hit that this player takes. */
export const damageTaken = (player: Player) =>
  isUsing(player, 'welldigger')
    ? 1 - strengthen(CLASS_ITEMS.welldigger.protection, player.item.tier)
    : 1;

/** The multiplier of the speed of this player, also from a kill streak and afflictions. */
export const itemSpeed = (player: Player) => {
  const { boost, haste } = player.item;
  return Math.max(boost.speed, haste.speed) * streakOf(player).speed * afflictedSpeed(player);
};

/** The same for the fire rate. */
export const itemFireRate = (player: Player) =>
  player.item.boost.fireRate * streakOf(player).fireRate;

/** The multiplier of the damage of an attack made now, which ends hiding. */
export function ambush({ class: classId, item }: Player) {
  const multiplier = 1 + item.ambush;
  item.ambush = 0;
  if (classId === 'shade') item.active = 0;
  return multiplier;
}

/** Ends everything that class items and monsters do to this player, apart from the cooldown. */
export function endEffects(player: Player) {
  const { item } = player;
  player.afflictions = {};
  item.active = 0;
  item.wanted = null;
  item.ambush = 0;
  item.boost = NO_BOOST;
  item.haste = NO_HASTE;
}

/** Makes sure that a client which knows nothing yet is told everything. */
export function forgetTold({ item }: Player) {
  item.told = toldNothing();
}

/** Runs one tick of the time that belongs to the player and not to a place. */
function passTime(item: ItemState) {
  if (item.active > 0) item.active--;
  if (item.cooldown > 0) item.cooldown--;
  if (item.boost.ticks > 0) {
    const ticks = item.boost.ticks - 1;
    item.boost = ticks > 0 ? { ...item.boost, ticks } : NO_BOOST;
  }
  if (item.haste.ticks > 0) {
    const ticks = item.haste.ticks - 1;
    item.haste = ticks > 0 ? { ...item.haste, ticks } : NO_HASTE;
  }
}

const distance = (a: Vector, b: Vector) => Math.hypot(a.x - b.x, a.y - b.y);

/** Farther from its target than any monster gets before it gives up, in tiles. */
const FIGHT_REACH = 24;

/** An effect in an instance. It surrounds the player `follows` or stays on a spot. */
interface Effect extends EffectState {
  user: Player;
  follows: Player | null;
  /** Ticks until an effect on a spot ends. The others end with the state of their player. */
  left: number;
}

/** What a rare or collector item adds, for as long as the item works. */
interface Power {
  id: SpecialId;
  user: Player;
  /** Where it works, or null when it follows the user. */
  spot: Vector | null;
  /** Ticks since the item was used. */
  age: number;
}

/** The monsters that a special does something to, for the clients to show. */
interface Strikes {
  special: SpecialId;
  spots: Vector[];
}
/** More than this at once would only hide the monsters. */
const MAX_STRIKES = 12;

/** The part of an instance that effects work on. */
interface Place {
  players: ReadonlySet<Player>;
  /** The monsters within this many tiles of a spot, and possibly a few more. */
  monstersNear: (spot: Vector, reach: number) => Monster[];
  /** Hurts a monster. The damage is before its defence. */
  hit: (monster: Monster, attacker: Player, damage: number) => void;
}

/** The class items at work in one instance. */
export class Effects {
  private readonly effects = new Set<Effect>();
  /** The monsters slowed in the last tick. */
  private slowed: Monster[] = [];
  private readonly powers = new Set<Power>();
  /** Where waves started in this tick, and those of the tick before until `tick`. */
  private waves: { started: Vector[]; seen: Vector[] } = { started: [], seen: [] };
  /** The same for the strikes of specials. */
  private strikes: { started: Strikes[]; seen: Strikes[] } = { started: [], seen: [] };

  constructor(
    private readonly nextId: () => number,
    private readonly place: Place,
  ) {}

  /** Runs one tick of a player's item, and uses it if the player asked for that. */
  act(player: Player) {
    const { item } = player;
    passTime(item);
    const { wanted } = item;
    item.wanted = null;
    // Asking too early changes nothing, so a modified client cannot skip the cooldown.
    if (!wanted || item.cooldown > 0) return;
    const { duration, cooldown, mana, range } = CLASS_ITEMS[player.class];
    if (player.mana < mana) return;
    player.mana -= mana;
    // Around the user the new effect follows the one that still lasts.
    item.active = toTicks(duration) + (range === 0 ? item.active : 0);
    item.cooldown = toTicks(cooldown);
    item.told.status = '';
    this.use(player, wanted);
    this.addPower(player, wanted);
    if (makesWave(player.equipment)) this.startWave(player);
  }

  /** Runs one tick of all effects, after the players and before the monsters. */
  tick() {
    this.waves = { started: [], seen: this.waves.started };
    this.strikes = { started: [], seen: this.strikes.started };
    for (const monster of this.slowed) monster.pace = 1;
    this.slowed = [];
    for (const effect of this.effects) {
      if (this.isOver(effect)) this.effects.delete(effect);
      else this.apply(effect);
    }
    for (const power of this.powers) this.runPower(power);
  }

  /** What has changed for this player since the last call. */
  tell(player: Player, view: Vector): ServerMessage[] {
    const { active, cooldown, told } = player.item;
    const fireRate = itemFireRate(player);
    const speed = itemSpeed(player);
    const effects = [...this.effects].filter(({ class: classId, follows, x, y }) => {
      const at = follows ?? { x, y };
      const { radius } = CLASS_ITEMS[classId];
      return (
        Math.abs(at.x - player.x) <= view.x + radius && Math.abs(at.y - player.y) <= view.y + radius
      );
    });
    // The client counts the ticks down by itself, so only the turning points matter.
    const status = [active > 0, speed, fireRate].join();
    const ids = effects.map(({ id }) => id).join();
    player.item.told = { ...told, effects: ids, status };
    const waves = this.waves.seen.filter(
      ({ x, y }) =>
        Math.abs(x - player.x) <= view.x + WAVE.radius &&
        Math.abs(y - player.y) <= view.y + WAVE.radius,
    );
    return [
      ...waves.map(({ x, y }) => ({ t: 'wave', x, y }) as const),
      ...this.strikes.seen.flatMap(({ special, spots }) => {
        const near = spots.filter(
          ({ x, y }) => Math.abs(x - player.x) <= view.x && Math.abs(y - player.y) <= view.y,
        );
        return near.length > 0 ? [{ t: 'strikes', special, spots: near } as const] : [];
      }),
      ...(ids === told.effects ? [] : [{ t: 'effects', effects } as const]),
      ...(status === told.status
        ? []
        : [{ t: 'status', active, cooldown, speed, fireRate } as const]),
    ];
  }

  private use(player: Player, wanted: Vector) {
    const { item } = player;
    switch (player.class) {
      case 'warrior': {
        const { radius, allies } = CLASS_ITEMS.warrior;
        for (const other of this.place.players)
          if (other === player) this.boost(player, player, 1);
          else if (distance(other, player) <= radius) this.boost(player, other, allies);
        return;
      }
      case 'shade':
        item.ambush = strengthen(CLASS_ITEMS.shade.ambush, item.tier);
        // Shots sent before the item was used no longer give the player away.
        player.shots = [];
        for (const monster of this.monstersNear(player, FIGHT_REACH))
          if (monster.target === player) lose(monster, item.active);
        return this.add(player, player);
      case 'archer':
        return this.add(player, null, this.aim(player, wanted));
      case 'mage': {
        const spot = this.aim(player, wanted);
        this.add(player, null, spot);
        return this.hitArea(player, spot, CLASS_ITEMS.mage.explosion);
      }
      default:
        this.add(player, player);
    }
  }

  private startWave({ x, y }: Player) {
    const middle = { x, y };
    this.waves.started.push(middle);
    for (const monster of this.monstersNear(middle, WAVE.radius)) push(monster, middle);
  }

  private apply(effect: Effect) {
    const { user } = effect;
    switch (effect.class) {
      case 'welldigger':
        for (const monster of this.monstersNear(user, CLASS_ITEMS.welldigger.radius))
          lure(monster, user);
        return;
      case 'herbalist':
        return this.healAround(user);
      case 'archer':
      case 'mage': {
        const { damage, radius } = CLASS_ITEMS[effect.class];
        if (effect.class === 'archer') {
          const slow = strengthen(CLASS_ITEMS.archer.slow, user.item.tier);
          for (const monster of this.monstersNear(effect, radius)) this.slow(monster, slow);
        }
        // Once per second, in the middle of it.
        if (effect.left % TICKS_PER_SECOND === TICKS_PER_SECOND / 2)
          this.hitArea(user, effect, damage);
        effect.left--;
        return;
      }
      case 'warrior':
      case 'shade':
      // These work through the state of the player.
    }
  }

  private isOver({ class: classId, follows, left }: Effect) {
    if (!follows) return left <= 0;
    const { active, boost } = follows.item;
    return !this.place.players.has(follows) || (classId === 'warrior' ? boost.ticks : active) === 0;
  }

  private add(user: Player, follows: Player | null, { x, y }: Vector = user) {
    // Around a player there is one effect of a kind, however often it is used.
    for (const effect of this.effects)
      if (follows && effect.follows === follows && effect.class === user.class)
        this.effects.delete(effect);
    this.effects.add({
      id: this.nextId(),
      class: user.class,
      special: (follows ?? user) === user ? (user.equipment.classItem?.special ?? null) : null,
      player: (follows ?? user).id,
      x,
      y,
      user,
      follows,
      left: toTicks(CLASS_ITEMS[user.class].duration),
    });
  }

  /**
   * Gives a player this part of the bonuses of a horn. Horns do not add up: a stronger one replaces
   * the bonuses, and an equal one makes them last longer.
   */
  private boost(user: Player, target: Player, part: number) {
    const { duration, speed, fireRate } = CLASS_ITEMS.warrior;
    const { tier } = user.item;
    const before = target.item.boost;
    const faster = 1 + part * strengthen(speed, tier);
    if (faster < before.speed) {
      // The user still sees what the item adds.
      if (target === user && user.equipment.classItem?.special) this.add(user, user);
      return;
    }
    target.item.boost = {
      ticks: toTicks(duration) + (faster === before.speed ? before.ticks : 0),
      speed: faster,
      fireRate: 1 + part * strengthen(fireRate, tier),
    };
    this.add(user, target, target);
  }

  private healAround(user: Player) {
    const { radius, healing, duration } = CLASS_ITEMS.herbalist;
    const share = strengthen(healing, user.item.tier) / toTicks(duration);
    for (const player of this.place.players) {
      if (distance(player, user) > radius) continue;
      this.heal(user, player, share);
    }
  }

  /** Restores this part of the full HP of a player. */
  private heal(user: Player, player: Player, share: number) {
    const { hp } = playerStats(player);
    if (player.isDead || player.hp >= hp) return;
    player.hp = Math.min(hp, player.hp + hp * share);
    // Healing someone in a fight is taking part in it.
    for (const { attackers } of this.monstersNear(player, FIGHT_REACH))
      if (attackers.has(player)) attackers.add(user);
  }

  /** Starts what the item of a player adds to the usual effect, if anything. */
  private addPower(user: Player, wanted: Vector) {
    const id = user.equipment.classItem?.special;
    if (!id) return;
    const isAimed = CLASS_ITEMS[user.class].range > 0 && !specialOf(id).aroundUser;
    // Around a player there is one of them, like the effect itself.
    if (!isAimed)
      for (const power of this.powers)
        if (power.user === user && !power.spot) this.powers.delete(power);
    const power = { id, user, spot: isAimed ? this.aim(user, wanted) : null, age: 0 };
    this.powers.add(power);
    this.startPower(power);
  }

  /** What a special does at the moment of use. */
  private startPower({ id, user, spot }: Power) {
    const special = specialOf(id);
    const middle = spot ?? user;
    const near = () => this.monstersNear(middle, special.radius);
    const allies = () =>
      [...this.place.players].filter(
        (player) =>
          player === user || (special.radius > 0 && distance(player, user) <= special.radius),
      );
    switch (special.kind) {
      case 'burst': {
        const monsters = near();
        this.strike(id, user, monsters, special.damage);
        if (special.pushes) for (const monster of monsters) push(monster, middle);
        return;
      }
      case 'freeze':
        return this.show(
          id,
          near().filter((monster) => hold(monster, toTicks(special.seconds))),
        );
      case 'expose': {
        const monsters = near();
        for (const monster of monsters) expose(monster, special.share, toTicks(special.seconds));
        return this.show(id, monsters);
      }
      case 'haste': {
        const speed = 1 + special.share;
        for (const { item } of allies())
          if (speed >= item.haste.speed)
            item.haste = { ticks: Math.max(item.haste.ticks, user.item.active), speed };
        return;
      }
      case 'heal':
        for (const player of allies()) this.heal(user, player, special.share);
        return;
      case 'leech': {
        const monsters = near();
        this.heal(user, user, Math.min(special.most, monsters.length * special.share));
        return this.show(id, monsters);
      }
      case 'mana': {
        const monsters = near();
        const { mana } = playerStats(user);
        const gained = Math.min(special.most, monsters.length * special.amount);
        user.mana = Math.min(mana, user.mana + gained);
        return this.show(id, monsters);
      }
      case 'bolts':
      case 'slow':
      case 'finale':
      // These work later, see `runPower`.
    }
  }

  /** Runs one tick of a special. */
  private runPower(power: Power) {
    const { id, user, spot } = power;
    const special = specialOf(id);
    const duration = toTicks(CLASS_ITEMS[user.class].duration);
    const isOver = spot ? power.age >= duration : user.item.active === 0;
    if (isOver || user.isDead || !this.place.players.has(user)) {
      this.powers.delete(power);
      return;
    }
    const near = () => this.monstersNear(spot ?? user, special.radius);
    power.age++;
    if (special.kind === 'slow') for (const monster of near()) this.slow(monster, special.share);
    // Once per second, in the middle of it.
    if (special.kind === 'bolts' && power.age % TICKS_PER_SECOND === TICKS_PER_SECOND / 2) {
      const middle = { ...(spot ?? user) };
      const nearest = near().sort((a, b) => distance(a, middle) - distance(b, middle));
      this.strike(id, user, nearest.slice(0, special.targets), special.damage);
    }
    if (special.kind === 'finale' && power.age === duration)
      this.strike(id, user, near(), special.damage);
  }

  /** Hurts these monsters with a special. */
  private strike(id: SpecialId, user: Player, monsters: Monster[], base: number) {
    this.show(id, monsters);
    const damage = damageBy(user, base, user.item.tier);
    for (const monster of monsters) this.place.hit(monster, user, damage);
  }

  /** Lets the clients show what a special does to these monsters. */
  private show(special: SpecialId, monsters: Monster[]) {
    if (monsters.length === 0) return;
    const spots = monsters.slice(0, MAX_STRIKES).map(({ x, y }) => ({ x, y }));
    this.strikes.started.push({ special, spots });
  }

  private slow(monster: Monster, share: number) {
    monster.pace = Math.min(monster.pace, 1 - share);
    this.slowed.push(monster);
  }

  private hitArea(user: Player, spot: Vector, base: number) {
    const damage = damageBy(user, base, user.item.tier);
    const { radius } = CLASS_ITEMS[user.class];
    for (const monster of this.monstersNear(spot, radius)) this.place.hit(monster, user, damage);
  }

  private monstersNear(spot: Vector, radius: number) {
    // Those killed in this tick are still among them.
    return this.place
      .monstersNear(spot, radius)
      .filter((monster) => monster.hp > 0 && distance(monster, spot) <= radius);
  }

  /** The wanted spot, or the farthest one in range in its direction. */
  private aim(player: Player, wanted: Vector): Vector {
    const { range } = CLASS_ITEMS[player.class];
    const part = range / Math.max(range, distance(player, wanted));
    return {
      x: player.x + (wanted.x - player.x) * part,
      y: player.y + (wanted.y - player.y) * part,
    };
  }
}
