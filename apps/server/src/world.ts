import {
  below,
  canBeNemesis,
  crownKiller,
  DUNGEON_CAPACITY,
  dungeonOpenedBy,
  MONSTERS,
  secretOf,
  touchableAt,
  DUNGEONS,
  feetOf,
  Flight,
  hitRadius,
  isDungeon,
  isSafe,
  Kind,
  Location,
  MAX_HIT_RADIUS,
  payForDeath,
  PORTAL_TICKS,
  TICKS_PER_SECOND,
  volley,
  riches,
  stride,
  topOf,
  type WayDown,
  weaponOf,
  zoneAt,
  type Attack,
  type Carriable,
  type ClassId,
  type CurseId,
  type CrownedState,
  type Death,
  type Descent,
  type DescentState,
  type Elixirs,
  type EntityState,
  type Equipment,
  type HeldItem,
  type Losses,
  type Potion,
  type PortalState,
  type Progress,
  type ServerMessage,
  type Snapshot,
  type TileMap,
  type Vector,
  type Volley,
  type Weapon,
} from '@damn/shared';
import { afflict, afflictionsOf, forgive, suffer, type Afflictions } from './afflictions.js';
import { BossFight, Changes, type Arena } from './arena.js';
import {
  COMBAT_TICKS,
  countHit,
  damageOf,
  heal,
  hurt,
  isWaiting,
  playerStats,
  regenerate,
  rewardKill,
  shotsPerTick,
  speedOf,
} from './combat.js';
import { grantCoins } from './coins.js';
import { generateDungeon, type DungeonPlan, type SecretRoom } from './dungeon.js';
import {
  attackOf,
  createItemState,
  Effects,
  forgetTold,
  isHidden,
  pay,
  type ItemState,
  type Prize,
} from './effects.js';
import { Grid } from './grid.js';
import { carry, NOTHING, type Carried } from './items.js';
import { isMiniboss, LAIRS, Lairs, NO_CHESTS, type Cleared } from './lairs.js';
import {
  addDrop,
  addReward,
  CHEST_ROLLS,
  expireDrops,
  halve,
  keepDrops,
  onGround,
  rollBossElixirs,
  rollElixir,
  rollLoot,
  rollPotion,
  rollSpill,
  SACK,
  groatsAt,
  SECRET_ROLLS,
  type Drop,
} from './loot.js';
import {
  act,
  createMonster,
  lastBreath,
  provoke,
  recover,
  RESPAWN_TICKS,
  type Monster,
  type Spawn,
} from './monsters.js';
import { Nemeses } from './nemesis.js';
import { createOutlands } from './outlands.js';
import { firstCalm, Overflows } from './overflow.js';
import { Parties } from './parties.js';
import { collectPotions } from './potions.js';
import { Surroundings } from './surroundings.js';
import { createMootHall } from './mootHall.js';
import { countForQuests } from './quests.js';
import { createTown } from './town.js';
import { chargeTeleport, clearActions, follow, type Passage } from './travel.js';
import { randomPause, Treasurers } from './treasurer.js';
import { createVault } from './vault.js';

/** How many players fit in one copy of a location. The next ones go to another copy. */
export const INSTANCE_CAPACITY = 60;
/** Half of the area sent to a client, in tiles. A little more than a landscape screen shows. */
export const VIEW = { x: 22, y: 15 };
/**
 * Monsters farther than this from every player, in tiles, stand still until someone comes. More
 * than `VIEW` and than any monster can see, so nobody can notice.
 */
const AWAKE_REACH = 26;
const NOBODY: ReadonlySet<Player> = new Set();
const SPAWN_SPREAD = 1;
/** Steps a player can catch up on after a network hiccup. More would let cheaters jump. */
export const MAX_SAVED_STEPS = 5;
/** Older steps of a player who sends more than time allows are dropped. */
export const MAX_QUEUED_STEPS = 10;
/** Older shots still waiting to be fired are dropped. */
export const MAX_QUEUED_SHOTS = 2;
/**
 * How long nobody has to be in a copy of the Outlands for its cleared lairs to be forgotten. Going
 * to town and back takes less, and whoever returns another day finds a new world.
 */
export const MEMORY_TICKS = 30 * 60 * TICKS_PER_SECOND;

export interface Player extends EntityState {
  kind: typeof Kind.player;
  class: ClassId;
  hp: number;
  mana: number;
  /** Ticks until the next potion can be drunk. */
  potionPause: number;
  /** Directions of the steps still to be taken, oldest first. */
  queue: Vector[];
  /** How many steps time allows right now. Each tick adds one, so nobody can walk faster. */
  allowance: number;
  /** Steps received and already taken or dropped. */
  steps: number;
  weapon: Weapon;
  /**
   * Everything it carries and the chest of its account, a copy of what is in the database. Only
   * `carry` changes it.
   */
  items: Carried;
  /** The equipped part of `items`. */
  equipment: Equipment;
  /** How many it has drunk, a copy of what is in the database. Replaced on every change. */
  elixirs: Elixirs;
  /** What lies on the ground here for this player alone. */
  drops: readonly Drop[];
  /** Shots still to be fired, oldest first, each after the step it was sent after. */
  shots: { angle: number; step: number }[];
  /** How many shots time allows right now, by the same rule as steps. */
  charge: number;
  /** Hits on monsters since the last one that healed, see `countHit`. */
  hits: number;
  item: ItemState;
  afflictions: Afflictions;
  /** Whether to send this player the projectiles of other players. */
  showsProjectiles: boolean;
  /** Changed here during play. The game saves it every 30 s and when the player leaves. */
  progress: Progress;
  /** The coins of the rest of its account, a copy of what is in the database. */
  otherCoins: number;
  /** What the rest of its account has bought once and for all, a copy like `otherCoins`. */
  otherUnlocks: readonly string[];
  /** Has run out of HP. It does nothing until the game moves it to town after this tick. */
  isDead: boolean;
  /** Loses no HP. Only an admin can ask for it, and it ends when the character leaves the game. */
  isImmortal: boolean;
  /** What the client still has to be told about the last death. */
  death: Death | null;
  /** Ticks for which it still counts as fighting. Leaving the game does not save it then. */
  combat: number;
  /** Ticks until the teleport, or null when it is not charging. */
  teleport: number | null;
  /** The player it leads to, or null when it leads to town. */
  follows: Player | null;
  /** Ticks until it can lead to another player again. */
  followPause: number;
  /** Ticks for which monsters neither see nor hit it after such a teleport. Attacking ends them. */
  arrival: number;
  /** Ticks in the Outlands until a treasurer comes to this player. */
  untilTreasurer: number;
  /** Ticks of walking or fighting in the Outlands until a well overflows near it. */
  calm: number;
  /** Where a player in a dungeon came from and goes back to. */
  origin: Origin | null;
  /** What works on it in the dungeon where it is. */
  curses: readonly CurseId[];
  /** Whether its player is gone and may still come back. */
  isAway: boolean;
  /** Set after an event too important to wait, such as a new level. Saves after this tick. */
  mustSave: boolean;
}

/** The place in the Outlands where a player entered a dungeon. */
interface Origin extends Vector {
  /** It may have closed since. */
  instance: Instance;
}

/** A well that opened during play. */
export class Portal implements PortalState {
  /** Created for the first player who enters. Everyone who follows gets to the same copy. */
  dungeon: Instance | null = null;

  constructor(
    readonly id: number,
    readonly to: Location,
    readonly x: number,
    readonly y: number,
    /** The tick at which it closes. */
    readonly closes: number,
    /** The level it leads to, for a way deeper down. */
    readonly descent?: Descent,
  ) {}

  get isFull() {
    return (this.dungeon?.players.size ?? 0) >= DUNGEON_CAPACITY;
  }
}

interface Projectile {
  shooter: Player | Monster;
  flight: Flight;
  /** Before the defence of whoever it hits. */
  damage: number;
  /** Ticks since it was fired. */
  age: number;
  /** A piercing projectile hits each target once. */
  hit: Set<Player | Monster>;
  /** What its first kill gives to the shooter, if anything. */
  prize?: Prize | undefined;
  /** What it turns into where it ends without a hit. */
  bursts?: Attack | undefined;
}

/** How far from a wall a projectile that hit it bursts, in tiles, so that the pieces can fly. */
const WALL_MARGIN = 0.2;

/** Whether projectiles fly through this one, who has just come or waits for its player. */
const isSpared = (target: Player | Monster) =>
  target.kind === Kind.player && (target.arrival > 0 || isWaiting(target));

type Fired = Extract<ServerMessage, { t: 'fired' }>;

/** Whether monsters cannot see this player, who hides, has just come or waits for its player. */
const isUnseen = (player: Player) => isHidden(player) || isSpared(player);

const isAlive = (target: Player | Monster) =>
  target.kind === Kind.player ? !target.isDead : target.health > 0;

/** One separate copy of a location. Players in different instances never meet. */
export class Instance {
  readonly players = new Set<Player>();
  readonly monsters = new Set<Monster>();
  readonly projectiles = new Set<Projectile>();
  readonly portals = new Set<Portal>();
  private ticks = 0;
  /** Shots of the last tick. */
  private fired: { shooter: Player | Monster; message: Fired }[] = [];
  /** The IDs of the monsters whose projectiles were taken away in the last tick. */
  disarmed: number[] = [];
  /** The monsters that began to show their attack in the last tick, and those that were stopped. */
  private windups: { started: Monster[]; stopped: Monster[] } = { started: [], stopped: [] };
  /** The monsters that each player has hurt in the last tick. */
  private struck = new Map<Player, Set<Monster>>();
  /** The monsters by place, until they move or a new one appears. */
  private monsterGrid: Grid<Monster> | null = null;
  private respawns: { tick: number; monster: Monster }[] = [];
  private readonly effects: Effects;
  private readonly lairs: Lairs;
  private readonly nemeses: Nemeses;
  /** Only in the Outlands. */
  private readonly treasurers: Treasurers | null = null;
  /** Only where wells can overflow, see `allowOverflows`. */
  private overflows: Overflows | null = null;
  /** The open chests of lairs and those of wells. A new list after every change. */
  private chests = { ofLairs: NO_CHESTS, ofWells: NO_CHESTS, all: NO_CHESTS };
  /** The tiles that differ from the map the players got. */
  readonly changes: Changes;
  /** One for every boss that players can get to. */
  private readonly fights: BossFight[] = [];
  /** What nobody has found yet. */
  private secret: SecretRoom | null;
  /** The boss that guards the way down, and the fight with it. Null without such a way. */
  private readonly guardian: { boss: Monster; fight: BossFight } | null = null;
  /** The portals to the levels below, once they are open. */
  private readonly waysDown: DescentState['ways'] = [];
  /** Whether the guardian is dead, so that players leave with their rewards. */
  isCleared = false;

  constructor(
    private readonly nextId: () => number,
    readonly map: TileMap,
    private readonly homes: Spawn[],
    readonly location: Location = Location.outlands,
    private readonly start: Vector = { x: map.width / 2, y: map.height / 2 },
    /** Lairs cleared in an earlier copy. */
    cleared?: Cleared,
    dungeon?: Pick<DungeonPlan, 'arena' | 'secret'>,
    /** Only in the dungeons with others below them. */
    readonly descent: Descent | null = null,
  ) {
    this.changes = new Changes(map);
    this.lairs = new Lairs(cleared);
    this.effects = new Effects(nextId, {
      map,
      players: this.players,
      monstersNear: (spot, reach) => this.monstersByPlace().between(spot, spot, reach),
      hit: (monster, attacker, damage) => this.hit(monster, attacker, damage),
    });
    this.nemeses = new Nemeses({
      map,
      players: this.players,
      monsters: this.monsters,
      nextId,
      appear: (monster) => this.appear(monster),
    });
    if (location === Location.outlands)
      this.treasurers = new Treasurers(map, start, {
        players: this.players,
        appear: (home) => {
          const monster = createMonster(this.nextId(), home);
          this.appear(monster);
          return monster;
        },
        vanish: (monster) => this.monsters.delete(monster),
      });
    const groups = new Map<number, Set<Monster>>();
    for (const home of homes) {
      if (home.lair && this.lairs.cleared.has(home.lair)) continue;
      const group = groups.get(home.group ?? NaN) ?? new Set();
      if (home.group !== undefined) groups.set(home.group, group);
      this.monsters.add(createMonster(this.nextId(), home, group));
    }
    const boss = [...this.monsters].find(({ home }) => home.isBoss);
    if (dungeon && boss) {
      const fight = this.prepareFight(dungeon.arena, boss);
      if (descent) this.guardian = { boss, fight };
    }
    this.secret = dungeon?.secret ?? null;
  }

  /** From now on wells overflow near the players here. */
  allowOverflows() {
    this.overflows = new Overflows({
      map: this.map,
      changes: this.changes,
      start: this.start,
      homes: this.homes,
      players: this.players,
      monsters: this.monsters,
      portals: this.portals,
      nextId: this.nextId,
      appear: (monster) => this.appear(monster),
    });
    return this.overflows;
  }

  /** The nearest well that overflows and that this player knows of. */
  overflowNear(player: Player) {
    return this.overflows?.near(player) ?? null;
  }

  private prepareFight(arena: Arena, boss: Monster) {
    const fight = new BossFight(arena, boss, this.changes, {
      players: this.players,
      monsters: this.monsters,
      nextId: this.nextId,
      kill: (player, killer) => this.die(player, killer),
      fire: (at, attack, angle) => this.fire(boss, attack, angle, 1, at),
    });
    this.fights.push(fight);
    return fight;
  }

  /** Touches an object next to this point that a secret needs. The last one opens it. */
  touch(position: Vector) {
    const condition = secretOf(this.location)?.condition;
    const at = touchableAt(this.map, this.location, position);
    if (condition?.by !== 'touch' || !at) return;
    this.changes.set(at, condition.touched);
    if (!this.map.tiles.includes(condition.object)) this.openSecret();
  }

  /** Breaks the cracked wall and brings the secret boss. Works once. */
  openSecret() {
    if (!this.secret) return;
    const { arena, boss, floor } = this.secret;
    this.secret = null;
    for (const tile of arena.door) this.changes.set(tile, floor);
    const monster = createMonster(this.nextId(), boss);
    this.appear(monster);
    // Only now, because it remembers what the door is like when it is open.
    this.prepareFight(arena, monster);
  }

  /** Opens the secret of a dungeon where every elite had to die, if none is left. */
  private countElites() {
    const isLeft = [...this.monsters].some(({ species }) => species.rank === 'elite');
    if (!isLeft && secretOf(this.location)?.condition.by === 'elites') this.openSecret();
  }

  /** A step also stops the teleport to town. */
  queueStep(player: Player, { x, y }: Vector) {
    // Here and not when the step is taken: one sent before the teleport may still be waiting.
    if (x !== 0 || y !== 0) player.teleport = null;
    player.queue.push({ x, y });
    if (player.queue.length <= MAX_QUEUED_STEPS) return;
    player.queue.shift();
    player.steps++;
  }

  /** Ignored in a safe place, where the client does not even ask. */
  queueShot(player: Player, angle: number) {
    if (isSafe(this.location)) return;
    player.shots.push({ angle, step: player.steps + player.queue.length });
    if (player.shots.length > MAX_QUEUED_SHOTS) player.shots.shift();
  }

  /** Uses the class item in the next tick. Ignored in a safe place, like shots. */
  queueItem(player: Player, { x, y }: Vector) {
    if (isSafe(this.location)) return;
    player.item.wanted = { x, y };
    player.arrival = 0;
  }

  tick() {
    this.ticks++;
    this.fired = [];
    this.disarmed = [];
    this.windups = { started: [], stopped: [] };
    this.struck.clear();
    while (this.respawns[0] && this.respawns[0].tick <= this.ticks) {
      const { monster } = this.respawns.shift() as { monster: Monster };
      const { home, group } = monster;
      // Nobody joins a fight of its group, or a weak player could never win it.
      if ([...group].some(({ state }) => state !== 'idle')) this.awaitRespawn(monster);
      else this.appear(createMonster(this.nextId(), home, group));
    }
    for (const home of this.lairs.returning(this.ticks, this.players))
      this.appear(createMonster(this.nextId(), home));
    for (const portal of this.portals) if (portal.closes <= this.ticks) this.portals.delete(portal);
    if (this.location === Location.outlands) this.nemeses.tick(this.ticks);
    this.moveProjectiles();
    for (const player of this.players) {
      if (player.isAway) keepDrops(player);
      else expireDrops(player, this.ticks);
      if (player.isDead) continue;
      if (player.potionPause > 0) player.potionPause--;
      if (player.combat > 0) player.combat--;
      player.allowance = Math.min(MAX_SAVED_STEPS, player.allowance + 1);
      regenerate(player);
      if (player.followPause > 0) player.followPause--;
      if (player.arrival > 0) player.arrival--;
      chargeTeleport(player);
      follow(this, player);
      const speed = speedOf(player);
      const perTick = shotsPerTick(player);
      player.charge = Math.min(1 + MAX_SAVED_STEPS * perTick, player.charge + perTick);
      this.shoot(player);
      // One step per tick looks smooth to others. One more may wait, which hides uneven arrival,
      // and only a longer queue is caught up on.
      do {
        const direction = player.queue.shift();
        if (!direction) break;
        Object.assign(player, stride(this.map, player, direction, speed));
        player.allowance--;
        player.steps++;
        this.shoot(player);
      } while (player.queue.length > 1 && player.allowance >= 1);
      collectPotions(player);
      this.effects.act(player);
      const killer = suffer(player);
      if (killer) this.die(player, killer);
    }
    this.effects.tick();
    this.treasurers?.tick();
    const surroundings = new Surroundings(this.players, AWAKE_REACH);
    const isAnyoneHidden = [...this.players].some(isUnseen);
    for (const monster of this.monsters) {
      recover(monster);
      const players = surroundings.near(monster);
      if (!players && monster.state === 'idle') continue;
      // Hidden players keep monsters awake, but cannot be their targets.
      const visible =
        players && isAnyoneHidden
          ? new Set([...players].filter((player) => !isUnseen(player)))
          : players;
      const targets = this.fights.reduce(
        (seen, fight) => fight.targets(monster, seen),
        visible ?? NOBODY,
      );
      if (monster.species.rank === 'runaway') {
        this.treasurers?.act(monster, targets);
        continue;
      }
      const wasWindingUp = monster.isWindingUp;
      const attack = act(monster, this.map, targets);
      if (!wasWindingUp && monster.isWindingUp) this.windups.started.push(monster);
      // An attack ends the warning by itself.
      if (wasWindingUp && !monster.isWindingUp && !attack) this.windups.stopped.push(monster);
      if (monster.target?.kind === Kind.player) (monster.target as Player).combat = COMBAT_TICKS;
      if (attack) this.fire(monster, attack.volley, attack.angle);
    }
    for (const fight of this.fights) fight.tick();
    this.overflows?.tick();
    this.monsterGrid = null;
  }

  private appear(monster: Monster) {
    this.monsters.add(monster);
    this.monsterGrid = null;
  }

  private monstersByPlace() {
    return (this.monsterGrid ??= new Grid(this.monsters));
  }

  /** Fires the waiting shots whose turn has come. */
  private shoot(player: Player) {
    for (;;) {
      const next = player.shots[0];
      if (!next || next.step > player.steps || player.charge < 1) return;
      player.shots.shift();
      player.charge--;
      player.arrival = 0;
      const { weapon, multiplier, prize } = attackOf(player);
      this.fire(player, weapon, next.angle, multiplier, player, prize);
    }
  }

  /** Fires from where the shooter stands, unless told otherwise. */
  private fire(
    shooter: Player | Monster,
    fired: Volley & Pick<Attack, 'bursts'>,
    angle: number,
    multiplier = 1,
    from: Vector = shooter,
    prize?: Prize,
  ) {
    const damage = damageOf(shooter, fired) * multiplier;
    for (const shot of volley(fired, from, angle)) {
      const flight = new Flight(this.map, shot);
      const { bursts } = fired;
      this.projectiles.add({ shooter, flight, damage, age: 0, hit: new Set(), prize, bursts });
      const message: Fired = { t: 'fired', tick: this.ticks, shooter: shooter.id, shot };
      this.fired.push({ shooter, message });
    }
  }

  /**
   * The projectiles of players hit only monsters and those of monsters only players. The others
   * are not even checked, so players cannot hurt each other.
   */
  private moveProjectiles() {
    if (this.projectiles.size === 0) return;
    const monsters: Grid<Player | Monster> = this.monstersByPlace();
    const players = new Grid<Player | Monster>(this.players);
    const bursting: Projectile[] = [];
    for (const projectile of this.projectiles) {
      const { shooter, flight, damage, hit, prize } = projectile;
      const from = flight.distanceAfter(projectile.age / TICKS_PER_SECOND);
      const to = flight.distanceAfter(++projectile.age / TICKS_PER_SECOND);
      // More than the radius, because a target's position is the point under its feet.
      const targets = (flight.shot.hostile ? players : monsters)
        .between(flight.at(from), flight.at(to), 2 * MAX_HIT_RADIUS + 1)
        .filter((target) => isAlive(target) && !hit.has(target) && !isSpared(target))
        .map((target) => ({
          target,
          distance: flight.hit(target, from, to, hitRadius(target.kind)) ?? Infinity,
        }))
        .filter(({ distance }) => distance < Infinity)
        .sort((a, b) => a.distance - b.distance);
      for (const { target } of flight.shot.piercing ? targets : targets.slice(0, 1)) {
        hit.add(target);
        if (target.kind === Kind.player && this.effects.block(target, shooter)) continue;
        this.hit(target, shooter, damage);
        if (prize && shooter.kind === Kind.player && target.hp <= 0) pay(shooter, prize);
        const { affliction } = flight.shot;
        if (affliction && target.kind === Kind.player && shooter.kind !== Kind.player)
          afflict(target, affliction, shooter);
      }
      if (to >= flight.length || (hit.size > 0 && !flight.shot.piercing)) {
        this.projectiles.delete(projectile);
        if (projectile.bursts && hit.size === 0) bursting.push(projectile);
      }
    }
    for (const { shooter, flight, bursts } of bursting) {
      // The boss may have died in this very tick.
      if (!bursts || !isAlive(shooter)) continue;
      const end = Math.max(0, flight.length - WALL_MARGIN);
      const heading = bursts.fixed ? 0 : flight.heading(end);
      this.fire(shooter, bursts, heading + (bursts.turn ?? 0), 1, feetOf(flight.at(end)));
    }
  }

  /** The damage is before the defence of the target. */
  private hit(target: Player | Monster, attacker: Player | Monster, damage: number) {
    // Nobody can hurt a treasurer who is already halfway down his hole.
    if (!isAlive(target)) return;
    if (this.fights.some((fight) => fight.isOutOfReach(target, attacker))) return;
    if (target.kind !== Kind.player && target.stance === 'warded') return;
    const isDead = hurt(target, damage);
    if (target.kind === Kind.player) {
      if (isDead) this.die(target, attacker.kind === Kind.player ? null : attacker);
      return;
    }
    if (attacker.kind === Kind.player) {
      attacker.combat = COMBAT_TICKS;
      countHit(attacker);
      const struck = this.struck.get(attacker);
      if (struck) struck.add(target);
      else this.struck.set(attacker, new Set([target]));
    }
    provoke(target, attacker, attacker.kind === Kind.player && isHidden(attacker));
    this.spill(target);
    if (isDead) this.kill(target);
  }

  /** Leaves behind what this hit knocked out of the sack of a treasurer, for everyone who hurt him. */
  private spill(monster: Monster) {
    const pieces = this.treasurers?.spilled(monster) ?? 0;
    for (const player of this.players) {
      if (!monster.attackers.has(player)) continue;
      const { class: classId, progress } = player;
      const { luck, newcomer } = progress;
      grantCoins(player, pieces * groatsAt(monster.level, SACK.piece));
      for (let i = 0; i < pieces; i++)
        for (const item of rollSpill(monster.level, { class: classId, luck, newcomer }))
          this.drop(player, monster, item);
    }
  }

  /** Brings a player here, to this point or the starting one. A safe place heals. */
  enter(player: Player, { x, y }: Vector = this.startingPoint()) {
    Object.assign(player, { x, y });
    player.drops = [];
    // Nobody arrives dead, wherever the dead are sent.
    if (isSafe(this.location) || player.isDead) heal(player);
    player.isDead = false;
    player.curses = this.descent?.curses ?? [];
    // Every step down starts fresh, so that the curses decide how far someone gets.
    if (this.descent?.depth) heal(player);
    forgetTold(player);
    this.players.add(player);
  }

  /** Somewhere around the starting point. */
  startingPoint(): Vector {
    const scatter = () => (Math.random() * 2 - 1) * SPAWN_SPREAD;
    return { x: this.start.x + scatter(), y: this.start.y + scatter() };
  }

  /** Takes the price of death. The game then moves the player to town. */
  private die(player: Player, killer: Monster | null) {
    player.isDead = true;
    const { progress } = player;
    const lost = payForDeath(progress);
    progress.deaths++;
    const nemesis = this.nemesisAfter(player, killer, lost);
    if (nemesis) progress.nemesis = nemesis;
    player.death = {
      killer: killer && { kind: killer.kind, level: killer.level },
      lost,
      left: { points: progress.points, luck: progress.luck },
      nemesis: nemesis && { name: nemesis.name, kills: nemesis.kills },
    };
    clearActions(player);
    for (const monster of this.monsters) if (monster.target === player) monster.target = null;
  }

  /** Who waits for the revenge of a player killed right now. Null if this killer cannot. */
  private nemesisAfter(player: Player, killer: Monster | null, lost: Losses) {
    if (!killer || !canBeNemesis(killer.species.rank)) return null;
    // A dungeon closes, so from there it follows the player out.
    const place = this.location === Location.outlands ? killer.home : player.origin;
    if (!place) return null;
    const { kind, level } = killer;
    const isSame = killer.crown?.owner === player;
    const at = { kind, level, x: place.x, y: place.y };
    return crownKiller(player.progress.nemesis, at, isSame, lost);
  }

  /** Call it when a player has left. */
  forget(player: Player) {
    this.players.delete(player);
    this.nemeses.leave(player);
  }

  private kill(monster: Monster) {
    this.monsters.delete(monster);
    // Before the loot, because it restores luck.
    const avenger = this.nemeses.bury(monster, this.ticks);
    monster.group.delete(monster);
    const { rank, difficulty } = monster.species;
    const isSecret = secretOf(this.location)?.boss === monster.kind;
    // A secret boss has no set of its own and shares that of the other boss.
    const lord = isDungeon(this.location) && isSecret ? DUNGEONS[this.location].boss : monster.kind;
    const { set } = MONSTERS[lord];
    const { lair } = monster.home;
    const wellChest = this.overflows?.bury(monster) ?? null;
    const chest = lair && isMiniboss(monster.home) ? lair.chest : wellChest;
    const isGuardian = this.guardian?.boss === monster;
    const rolls = chest ? CHEST_ROLLS : isSecret ? SECRET_ROLLS : 1;
    const zone = this.zoneOf(monster);
    // The miniboss of a well lives in every zone, so its elixirs are those of the lairs there.
    const rating = wellChest ? MONSTERS[LAIRS[zone].miniboss].difficulty : difficulty;
    for (const player of this.players) {
      if (!monster.attackers.has(player)) continue;
      rewardKill(player, monster);
      countForQuests(player, { kind: monster.kind, rank, zone });
      const { class: classId, progress } = player;
      const { luck, newcomer } = progress;
      const source = player === avenger ? 'nemesis' : rank;
      const items: Carriable[] = Array.from({ length: rolls }, () =>
        rollLoot(
          { rank: source, level: monster.level, set, riches: isGuardian ? this.riches : 1 },
          { class: classId, luck, newcomer },
        ),
      ).flat();
      if (rating) items.push(...rollBossElixirs(rating));
      if (rank === 'runaway') grantCoins(player, groatsAt(monster.level, SACK.rest));
      const elixir = rollElixir(rank, zone);
      if (elixir) items.push(elixir);
      const potion = rollPotion(source);
      // The loot of a miniboss lies in front of its chest. Items on one spot share a bag.
      const { x, y } = chest ? { x: chest.x + 0.5, y: chest.y + 1.9 } : monster;
      if (isGuardian) {
        progress.reward = addReward(progress.reward, items);
        player.mustSave = true;
      } else for (const item of items) this.drop(player, { x, y }, item);
      if (potion) this.drop(player, { x: x - 0.6, y }, potion);
    }
    for (const fight of this.fights) fight.end(monster);
    if (rank === 'boss' || rank === 'miniboss') this.calmDown(monster);
    if (monster.home.isBoss) this.open(Location.outlands, monster, Infinity);
    if (isGuardian) this.openWaysDown(monster);
    if (this.descent?.curses.includes('last-breath') && !monster.home.isBoss) this.burst(monster);
    if (rank === 'elite') this.countElites();
    // The next treasurer comes on his own.
    if (rank === 'runaway') return;
    // What was killed in a dungeon stays dead.
    if (isDungeon(this.location)) return;
    if (lair) this.lairs.bury(monster.home, this.ticks);
    else if (!monster.crown?.isGuest && !monster.home.overflow) this.awaitRespawn(monster);
    const dungeon = dungeonOpenedBy(monster.kind, zone);
    if (dungeon !== null && Math.random() < DUNGEONS[dungeon].chance)
      this.open(dungeon, monster, this.ticks + PORTAL_TICKS);
  }

  /** Takes away everything that this monster has fired, so that it hurts nobody any more. */
  private disarm(monster: Monster) {
    for (const projectile of this.projectiles)
      if (projectile.shooter === monster) this.projectiles.delete(projectile);
    this.disarmed.push(monster.id);
  }

  /**
   * Nobody dies after winning: the projectiles of a dead boss, and in a dungeon those of its
   * helpers that are gone with it, vanish together with what it has done to the players.
   */
  private calmDown(boss: Monster) {
    const gone = new Set([boss]);
    for (const { shooter } of boss.home.isBoss ? this.projectiles : [])
      if (shooter.kind !== Kind.player && !this.monsters.has(shooter)) gone.add(shooter);
    for (const monster of gone) this.disarm(monster);
    for (const player of this.players) forgive(player, boss);
  }

  /** What the curse of the last breath makes of the death of a monster. */
  private burst(monster: Monster) {
    const breath = lastBreath(monster);
    if (breath) this.fire(monster, breath, Math.random() * 2 * Math.PI);
  }

  /** The zone where a monster lives, or the one its dungeon belongs to. */
  private zoneOf({ home }: Monster) {
    // Below the Blacklands every dungeon counts as one of theirs.
    if (this.descent) return 'Blacklands';
    return isDungeon(this.location)
      ? DUNGEONS[this.location].zone
      : zoneAt(Math.hypot(home.x - this.start.x, home.y - this.start.y)).name;
  }

  private awaitRespawn(monster: Monster) {
    this.respawns.push({ tick: this.ticks + RESPAWN_TICKS, monster });
  }

  /** Opens a portal. */
  open(to: Location, { x, y }: Vector, closes: number, descent?: Descent) {
    const portal = new Portal(this.nextId(), to, x, y, closes, descent);
    this.portals.add(portal);
    return portal;
  }

  private get riches() {
    return this.descent ? riches(this.descent) : 1;
  }

  /** Opens the wells to the next level, beside the way out. */
  private openWaysDown(at: Vector) {
    if (!this.descent || !this.guardian || !isDungeon(this.location)) return;
    this.isCleared = true;
    const ways = below(this.location, this.descent);
    const spots = this.guardian.fight.freeSpots(at, ways.length);
    spots.forEach((spot, i) => {
      const { location, curse, ...descent } = ways[i] as WayDown;
      const portal = this.open(location, spot, Infinity, descent);
      this.waysDown.push({ portal: portal.id, curse });
    });
  }

  /** What this player should know about the levels below, or null where there are none. */
  descentOf({ progress: { reward } }: Player): DescentState | null {
    if (!this.descent) return null;
    const { depth, curses } = this.descent;
    const { isCleared, waysDown: ways } = this;
    return { depth, curses, isCleared, ways, reward: reward.map(({ item }) => item.id) };
  }

  /** In front of the arena of the boss of a dungeon, or null without a living one. */
  get bossDoor(): Vector | null {
    return this.fights[0]?.doorstep() ?? null;
  }

  /** The tiles of the open chests. A new list after every change. */
  get openChests() {
    const ofLairs = this.lairs.openChests;
    const ofWells = this.overflows?.chests ?? NO_CHESTS;
    if (ofLairs !== this.chests.ofLairs || ofWells !== this.chests.ofWells)
      this.chests = { ofLairs, ofWells, all: [...ofLairs, ...ofWells] };
    return this.chests.all;
  }

  /** The lairs nobody returns to, also in the next copy. */
  get clearedLairs(): Cleared {
    return this.lairs.cleared;
  }

  /** The open portals this player can see. */
  portalsNear(player: Player) {
    return [...this.portals].filter(
      ({ x, y }) => Math.abs(x - player.x) <= VIEW.x && Math.abs(y - player.y) <= VIEW.y,
    );
  }

  /** The nemeses this player can see. */
  crownedNear(player: Player): CrownedState[] {
    return this.nemeses
      .near(player, VIEW)
      .flatMap(({ id, crown }) =>
        crown ? [{ id, name: crown.name, isOwn: crown.owner === player }] : [],
      );
  }

  /** Puts an item on the ground for one player. `itemId` is that of an item it had before. */
  drop(owner: Player, at: Vector, item: Carriable | Potion, itemId?: string) {
    addDrop(owner, at, item, this.nextId(), this.ticks, itemId);
  }

  /** The only objects a player may learn about, including the player. */
  near(player: Player): EntityState[] {
    const { x, y } = player;
    return [...this.players, ...this.monstersByPlace().between(player, player, VIEW)].filter(
      (other) => Math.abs(other.x - x) <= VIEW.x && Math.abs(other.y - y) <= VIEW.y,
    );
  }

  snapshot(player: Player): Snapshot {
    const { steps, x, y, progress } = player;
    const { hp: maxHp, mana: maxMana } = playerStats(player);
    return {
      t: 'snapshot',
      tick: this.ticks,
      steps,
      x,
      y,
      level: progress.level,
      xp: progress.xp,
      hp: Math.ceil(player.hp),
      maxHp,
      // Rounded down, so that whoever sees enough mana for the class item has it.
      mana: Math.floor(player.mana),
      maxMana,
      healthPotions: progress.healthPotions,
      manaPotions: progress.manaPotions,
      luck: progress.luck,
      teleport: player.teleport ?? 0,
      follows: player.teleport !== null && player.follows !== null,
      entities: this.near(player),
    };
  }

  /** What has changed in everything that is at work here, for this player. */
  effectsNear(player: Player) {
    return [...this.effects.tell(player, VIEW), ...this.tellRites(player)];
  }

  /** What has changed in the rite of a boss and in what ails this player. */
  private tellRites(player: Player): ServerMessage[] {
    const { rite, afflictions } = player.item.told;
    const state = this.fights.map(({ riteState }) => riteState).find(Boolean) ?? null;
    const ails = afflictionsOf(player).map((id) => ({
      id,
      left: player.afflictions[id]?.left ?? 0,
    }));
    const now = {
      rite: state ? [state.boss, state.phase, state.isWarded].join() : '',
      afflictions: ails.map(({ id }) => id).join(),
    };
    player.item.told = { ...player.item.told, ...now };
    return [
      ...(now.rite === rite ? [] : [{ t: 'rite', rite: state } as const]),
      ...(now.afflictions === afflictions
        ? []
        : [{ t: 'afflictions', afflictions: ails } as const]),
    ];
  }

  /** The IDs of the monsters that this player has hurt in the last tick, in any way. */
  struckBy(player: Player): number[] {
    return Array.from(this.struck.get(player) ?? [], ({ id }) => id);
  }

  /** What to tell this player about monsters that are about to attack, or null for nothing. */
  windupsNear({ x, y }: Player): Extract<ServerMessage, { t: 'windup' }> | null {
    const idsOf = (monsters: Monster[]) =>
      monsters
        .filter((other) => Math.abs(other.x - x) <= VIEW.x && Math.abs(other.y - y) <= VIEW.y)
        .map(({ id }) => id)
        // As many as fit in a message.
        .slice(0, 255);
    const started = idsOf(this.windups.started);
    const stopped = idsOf(this.windups.stopped);
    return started.length + stopped.length > 0 ? { t: 'windup', started, stopped } : null;
  }

  /** The shots of the last tick a player should be told about. */
  firedNear(player: Player): Fired[] {
    return this.fired
      .filter(({ shooter, message: { shot } }) => {
        // A shot from outside the view can fly into it.
        const inView =
          Math.abs(shot.x - player.x) <= VIEW.x + shot.range &&
          Math.abs(shot.y - player.y) <= VIEW.y + shot.range;
        const wanted = shot.hostile || (player.showsProjectiles && shooter !== player);
        return wanted && inView;
      })
      .map(({ message }) => message);
  }
}

/** Makes a new copy of a location. */
function createInstance(
  location: Location,
  nextId: () => number,
  cleared: () => Cleared,
  descent?: Descent,
) {
  switch (location) {
    case Location.town:
      return new Instance(nextId, createTown(), [], location);
    case Location.vault:
      return new Instance(nextId, createVault(), [], location);
    case Location.mootHall:
      return new Instance(nextId, createMootHall(), [], location);
    case Location.outlands: {
      const { map, monsters } = createOutlands();
      const outlands = new Instance(nextId, map, monsters, location, undefined, cleared());
      outlands.allowOverflows();
      return outlands;
    }
    default: {
      const seed = Math.floor(Math.random() * 2 ** 32);
      const level = descent ?? topOf(location);
      const plan = generateDungeon(location, seed, level ?? undefined);
      const { map, monsters, start } = plan;
      return new Instance(nextId, map, monsters, location, start, undefined, plan, level);
    }
  }
}

/** All instances in the process. */
export class World {
  readonly instances = new Set<Instance>();
  readonly parties = new Parties();
  private lastId = 0;
  private readonly nextId = () => ++this.lastId;
  private ticks = 0;
  /**
   * The cleared lairs of copies of the Outlands that have closed, for the ones that open later. A
   * player alone in a copy closes it by leaving, and would find every chest full again.
   */
  private cleared: { tick: number; lairs: Cleared }[] = [];

  /** New players land in `start`. */
  constructor(private readonly start: Location = Location.outlands) {}

  /**
   * The copy of a location where the traveller's party is, even if it is full. Otherwise the first
   * one with a free place, or a new one.
   */
  private copyOf(wanted: Location, traveller?: Player) {
    const party = traveller ? [...this.parties.membersOf(traveller)] : [];
    const copies = [...this.instances].filter(({ location }) => location === wanted);
    return (
      copies.find(({ players }) => party.some((member) => players.has(member))) ??
      copies.find(({ players }) => players.size < INSTANCE_CAPACITY) ??
      this.create(wanted)
    );
  }

  private create(location: Location, descent?: Descent) {
    const instance = createInstance(location, this.nextId, () => this.takeCleared(), descent);
    this.instances.add(instance);
    return instance;
  }

  /** The copy of a dungeon behind a portal. If everyone has left it, there is a new one. */
  private dungeonBehind(portal: Portal) {
    if (!portal.dungeon || !this.instances.has(portal.dungeon))
      portal.dungeon = this.create(portal.to, portal.descent);
    return portal.dungeon;
  }

  /** Puts a new player in the starting location. */
  join(progress: Progress, classId: ClassId, items: Carried = NOTHING, elixirs: Elixirs = {}) {
    const instance = this.copyOf(this.start);
    const player: Player = {
      id: this.nextId(),
      kind: Kind.player,
      class: classId,
      hp: 0,
      mana: 0,
      potionPause: 0,
      x: 0,
      y: 0,
      queue: [],
      allowance: 0,
      steps: 0,
      health: 1,
      weapon: weaponOf(classId, {}),
      items: NOTHING,
      equipment: {},
      elixirs,
      drops: [],
      shots: [],
      charge: 1,
      hits: 0,
      item: createItemState(),
      afflictions: {},
      showsProjectiles: false,
      progress,
      otherCoins: 0,
      otherUnlocks: [],
      isDead: false,
      isImmortal: false,
      death: null,
      combat: 0,
      teleport: null,
      follows: null,
      followPause: 0,
      arrival: 0,
      untilTreasurer: randomPause(),
      calm: firstCalm(),
      origin: null,
      curses: [],
      isAway: false,
      mustSave: false,
    };
    carry(player, items);
    heal(player);
    instance.enter(player);
    // Its last game ended before it could pick everything up.
    this.pay(instance, player, progress.reward);
    return { instance, player };
  }

  /**
   * Moves a player to another location and returns the copy they are in now. A way out of a dungeon
   * leads to the place where the player entered the first one, if need be in another copy.
   */
  travel(from: Instance, player: Player, { to, portal }: Passage) {
    // Whatever still lies on the ground stays behind.
    const reward = from.descent ? this.rewardLeaving(from, player) : [];
    const origin = to === Location.outlands ? player.origin : null;
    const { x, y } = player;
    this.leave(from, player);
    clearActions(player);
    let instance: Instance;
    if (portal && isDungeon(to)) {
      instance = this.dungeonBehind(portal);
      // Deeper down it stays the way out of all the levels. An admin can also come from the town.
      if (from.location === Location.outlands) player.origin = { instance: from, x, y };
    } else {
      const isOpen = origin && this.instances.has(origin.instance);
      const hasPlace = origin && origin.instance.players.size < INSTANCE_CAPACITY;
      instance = isOpen && hasPlace ? origin.instance : this.copyOf(to, player);
      player.origin = null;
    }
    instance.enter(player, origin ?? undefined);
    if (!instance.descent) this.pay(instance, player, reward);
    else if (!from.descent) player.progress.reward = [];
    player.mustSave = true;
    return instance;
  }

  /**
   * What a player who leaves this place now has of the reward: all of it after the death of the
   * boss, only half by dying or by leaving earlier, and elsewhere what still lies on the ground.
   */
  rewardLeaving({ descent, isCleared }: Instance, player: Player): readonly HeldItem[] {
    const { progress, drops, isDead } = player;
    if (!descent) return onGround(progress.reward, drops);
    return isCleared && !isDead ? progress.reward : halve(progress.reward);
  }

  /** Puts a reward at the feet of the player, all in one bag. */
  private pay(instance: Instance, player: Player, reward: readonly HeldItem[]) {
    player.progress.reward = reward;
    for (const { id, item } of reward) instance.drop(player, player, item, id);
  }

  leave(instance: Instance, player: Player) {
    instance.forget(player);
    if (instance.players.size > 0) return;
    this.instances.delete(instance);
    const lairs = instance.clearedLairs;
    if (lairs.size > 0) this.cleared.push({ tick: this.ticks, lairs });
  }

  /** The lairs cleared in the copy that closed last, unless that was too long ago. */
  private takeCleared(): Cleared {
    this.cleared = this.cleared.filter(({ tick }) => this.ticks - tick < MEMORY_TICKS);
    return this.cleared.pop()?.lairs ?? new Set();
  }

  tick() {
    this.ticks++;
    for (const instance of this.instances) instance.tick();
  }
}
