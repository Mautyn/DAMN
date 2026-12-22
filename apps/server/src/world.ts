import {
  Flight,
  HIT_RADIUS,
  isSafe,
  Kind,
  Location,
  TICKS_PER_SECOND,
  volley,
  walk,
  weaponOf,
  type ClassId,
  type EntityState,
  type Equipment,
  type Item,
  type Progress,
  type ServerMessage,
  type Snapshot,
  type TileMap,
  type Vector,
  type Volley,
  type Weapon,
} from '@damn/shared';
import {
  damageOf,
  heal,
  hurt,
  playerStats,
  regenerate,
  rewardKill,
  shotsPerTick,
} from './combat.js';
import { Grid } from './grid.js';
import { carry, NOTHING, type Carried } from './items.js';
import { addDrop, expireDrops, rollLoot, type Drop } from './loot.js';
import { act, createMonster, provoke, type Monster, type Spawn } from './monsters.js';
import { createOutlands } from './outlands.js';
import { Surroundings } from './surroundings.js';
import { createTown } from './town.js';
import { chargeTeleport, clearActions } from './travel.js';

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
export const RESPAWN_TICKS = 30 * TICKS_PER_SECOND;

export interface Player extends EntityState {
  kind: typeof Kind.player;
  class: ClassId;
  hp: number;
  /** Directions of the steps still to be taken, oldest first. */
  queue: Vector[];
  /** How many steps time allows right now. Each tick adds one, so nobody can walk faster. */
  allowance: number;
  /** Steps received and already taken or dropped. */
  steps: number;
  weapon: Weapon;
  /** Everything it carries, a copy of what is in the database. Only `carry` changes it. */
  items: Carried;
  /** The equipped part of `items`. */
  equipment: Equipment;
  /** What lies on the ground here for this player alone. */
  drops: readonly Drop[];
  /** Shots still to be fired, oldest first, each after the step it was sent after. */
  shots: { angle: number; step: number }[];
  /** How many shots time allows right now, by the same rule as steps. */
  charge: number;
  /** Whether to send this player the projectiles of other players. */
  showsProjectiles: boolean;
  /** Changed here during play. The game saves it every 30 s and when the player leaves. */
  progress: Progress;
  /** Ticks until the teleport to town, or null when it is not charging. */
  teleport: number | null;
  /** Set after an event too important to wait, such as a new level. Saves after this tick. */
  mustSave: boolean;
}

interface Projectile {
  shooter: Player | Monster;
  flight: Flight;
  /** Before the defence of whoever it hits. */
  damage: number;
  /** How far it has flown. */
  distance: number;
  /** A piercing projectile hits each target once. */
  hit: Set<Player | Monster>;
}

type Fired = Extract<ServerMessage, { t: 'fired' }>;

/** One separate copy of a location. Players in different instances never meet. */
export class Instance {
  readonly players = new Set<Player>();
  readonly monsters = new Set<Monster>();
  readonly projectiles = new Set<Projectile>();
  private ticks = 0;
  /** Shots of the last tick. */
  private fired: { shooter: Player | Monster; message: Fired }[] = [];
  /** The monsters by place, until they move. */
  private monsterGrid: Grid<Monster> | null = null;
  private respawns: { tick: number; monster: Monster }[] = [];

  constructor(
    private readonly nextId: () => number,
    readonly map: TileMap,
    homes: Spawn[],
    readonly location: Location = Location.outlands,
  ) {
    for (const home of homes) this.monsters.add(createMonster(this.nextId(), home));
  }

  queueStep(player: Player, { x, y }: Vector) {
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

  tick() {
    this.ticks++;
    this.fired = [];
    this.monsterGrid = null;
    while (this.respawns[0] && this.respawns[0].tick <= this.ticks) {
      const { monster } = this.respawns.shift() as { monster: Monster };
      this.monsters.add(createMonster(this.nextId(), monster.home));
    }
    this.moveProjectiles();
    for (const player of this.players) {
      expireDrops(player, this.ticks);
      player.allowance = Math.min(MAX_SAVED_STEPS, player.allowance + 1);
      regenerate(player);
      chargeTeleport(player);
      const { speed } = playerStats(player);
      const perTick = shotsPerTick(player);
      player.charge = Math.min(1 + MAX_SAVED_STEPS * perTick, player.charge + perTick);
      this.shoot(player);
      // One step per tick looks smooth to others. One more may wait, which hides uneven arrival,
      // and only a longer queue is caught up on.
      do {
        const direction = player.queue.shift();
        if (!direction) break;
        Object.assign(player, walk(this.map, player, direction, speed));
        player.allowance--;
        player.steps++;
        this.shoot(player);
      } while (player.queue.length > 1 && player.allowance >= 1);
    }
    const surroundings = new Surroundings(this.players, AWAKE_REACH);
    for (const monster of this.monsters) {
      const players = surroundings.near(monster);
      if (!players && monster.state === 'idle') continue;
      const attack = act(monster, this.map, players ?? NOBODY);
      if (attack) this.fire(monster, attack.volley, attack.angle);
    }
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
      this.fire(player, player.weapon, next.angle);
    }
  }

  private fire(shooter: Player | Monster, fired: Volley, angle: number) {
    const damage = damageOf(shooter, fired);
    for (const shot of volley(fired, shooter, angle)) {
      const flight = new Flight(this.map, shot);
      this.projectiles.add({ shooter, flight, damage, distance: 0, hit: new Set() });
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
    for (const projectile of this.projectiles) {
      const { shooter, flight, damage, distance: from, hit } = projectile;
      const to = Math.min(flight.length, from + flight.shot.speed / TICKS_PER_SECOND);
      projectile.distance = to;
      // One tile more than the radius, because a target's position is the point under its feet.
      const targets = (flight.shot.hostile ? players : monsters)
        .between(flight.at(from), flight.at(to), HIT_RADIUS + 1)
        .filter((target) => target.health > 0 && !hit.has(target))
        .map((target) => ({ target, distance: flight.hit(target, from, to) ?? Infinity }))
        .filter(({ distance }) => distance < Infinity)
        .sort((a, b) => a.distance - b.distance);
      for (const { target } of flight.shot.piercing ? targets : targets.slice(0, 1)) {
        hit.add(target);
        const isDead = hurt(target, damage);
        if (target.kind === Kind.player) {
          if (isDead) this.revive(target);
        } else {
          provoke(target, shooter);
          if (isDead) this.kill(target);
        }
      }
      if (to >= flight.length || (hit.size > 0 && !flight.shot.piercing))
        this.projectiles.delete(projectile);
    }
  }

  /** Brings a player here, to the starting point. A safe place heals. */
  enter(player: Player) {
    Object.assign(player, this.startingPoint());
    player.drops = [];
    if (isSafe(this.location)) heal(player);
    this.players.add(player);
  }

  /** Somewhere around the starting point. */
  startingPoint(): Vector {
    const scatter = () => (Math.random() * 2 - 1) * SPAWN_SPREAD;
    return { x: this.map.width / 2 + scatter(), y: this.map.height / 2 + scatter() };
  }

  /** Brings a dead player back at the starting point. Death costs nothing yet. */
  private revive(player: Player) {
    Object.assign(player, this.startingPoint());
    heal(player);
    clearActions(player);
    for (const monster of this.monsters) if (monster.target === player) monster.target = null;
  }

  private kill(monster: Monster) {
    this.monsters.delete(monster);
    const { rank } = monster.species;
    for (const player of this.players) {
      if (!monster.attackers.has(player)) continue;
      rewardKill(player, monster);
      const { class: classId, progress } = player;
      const loot = rollLoot(
        { rank, level: monster.level },
        { class: classId, luck: progress.luck },
      );
      for (const item of loot) this.drop(player, monster, item);
    }
    this.respawns.push({ tick: this.ticks + RESPAWN_TICKS, monster });
  }

  /** Puts an item on the ground for one player. `itemId` is that of an item it had before. */
  drop(owner: Player, at: Vector, item: Item, itemId?: string) {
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
    return {
      t: 'snapshot',
      tick: this.ticks,
      steps,
      x,
      y,
      level: progress.level,
      xp: progress.xp,
      hp: Math.ceil(player.hp),
      maxHp: playerStats(player).hp,
      teleport: player.teleport ?? 0,
      entities: this.near(player),
    };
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
function createInstance(location: Location, nextId: () => number) {
  switch (location) {
    case Location.town:
      return new Instance(nextId, createTown(), [], location);
    case Location.outlands: {
      const { map, monsters } = createOutlands();
      return new Instance(nextId, map, monsters, location);
    }
  }
}

/** All instances in the process. */
export class World {
  readonly instances = new Set<Instance>();
  private lastId = 0;
  private readonly nextId = () => ++this.lastId;

  /** New players land in `start`. */
  constructor(private readonly start: Location = Location.outlands) {}

  /** The first copy of a location with a free place, or a new one. */
  private copyOf(wanted: Location) {
    let instance = [...this.instances].find(
      ({ location, players }) => location === wanted && players.size < INSTANCE_CAPACITY,
    );
    if (!instance) this.instances.add((instance = createInstance(wanted, this.nextId)));
    return instance;
  }

  /** Puts a new player in the starting location. */
  join(progress: Progress, classId: ClassId, items: Carried = NOTHING) {
    const instance = this.copyOf(this.start);
    const player: Player = {
      id: this.nextId(),
      kind: Kind.player,
      class: classId,
      hp: 0,
      x: 0,
      y: 0,
      queue: [],
      allowance: 0,
      steps: 0,
      health: 1,
      weapon: weaponOf(classId, {}),
      items: NOTHING,
      equipment: {},
      drops: [],
      shots: [],
      charge: 1,
      showsProjectiles: false,
      progress,
      teleport: null,
      mustSave: false,
    };
    carry(player, items);
    heal(player);
    instance.enter(player);
    return { instance, player };
  }

  /** Moves a player to another location and returns the copy they are in now. */
  travel(from: Instance, player: Player, to: Location) {
    this.leave(from, player);
    clearActions(player);
    const instance = this.copyOf(to);
    instance.enter(player);
    player.mustSave = true;
    return instance;
  }

  leave(instance: Instance, player: Player) {
    instance.players.delete(player);
    if (instance.players.size === 0) this.instances.delete(instance);
  }

  tick() {
    for (const instance of this.instances) instance.tick();
  }
}
