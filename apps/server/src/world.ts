import {
  Flight,
  HIT_RADIUS,
  Kind,
  PICKAXE,
  TICKS_PER_SECOND,
  volley,
  walk,
  type EntityState,
  type ServerMessage,
  type Snapshot,
  type TileMap,
  type Vector,
  type Weapon,
} from '@damn/shared';
import { Grid } from './grid.js';
import { createMeadow, MEADOW_MONSTERS } from './meadow.js';

/** How many players fit in one copy of a location. The next ones go to another copy. */
export const INSTANCE_CAPACITY = 60;
/** Half of the area sent to a client, in tiles. A little more than a landscape screen shows. */
export const VIEW = { x: 22, y: 15 };
const SPAWN_SPREAD = 1;
/** Steps a player can catch up on after a network hiccup. More would let cheaters jump. */
export const MAX_SAVED_STEPS = 5;
/** Older steps of a player who sends more than time allows are dropped. */
export const MAX_QUEUED_STEPS = 10;
/** Older shots still waiting to be fired are dropped. */
export const MAX_QUEUED_SHOTS = 2;
/** Level 1. Formulas for other levels arrive in M3. */
export const MONSTER_HP = 70;
export const RESPAWN_TICKS = 5 * TICKS_PER_SECOND;

export interface Player extends EntityState {
  /** Directions of the steps still to be taken, oldest first. */
  queue: Vector[];
  /** How many steps time allows right now. Each tick adds one, so nobody can walk faster. */
  allowance: number;
  /** Steps received and already taken or dropped. */
  steps: number;
  weapon: Weapon;
  /** Shots still to be fired, oldest first, each after the step it was sent after. */
  shots: { angle: number; step: number }[];
  /** How many shots time allows right now, by the same rule as steps. */
  charge: number;
  /** Whether to send this player the projectiles of other players. */
  showsProjectiles: boolean;
}

export interface Monster extends EntityState {
  hp: number;
  maxHp: number;
}

interface Projectile {
  flight: Flight;
  damage: number;
  /** How far it has flown. */
  distance: number;
  /** A piercing projectile hits each monster once. */
  hit: Set<Monster>;
}

type Fired = Extract<ServerMessage, { t: 'fired' }>;

/** One separate copy of a location. Players in different instances never meet. */
export class Instance {
  readonly players = new Set<Player>();
  readonly monsters = new Set<Monster>();
  readonly projectiles = new Set<Projectile>();
  private ticks = 0;
  /** Shots of the last tick. */
  private fired: { shooter: Player; message: Fired }[] = [];
  private respawns: { tick: number; at: Vector }[] = [];

  constructor(
    private readonly nextId: () => number,
    readonly map: TileMap = createMeadow(),
    monsters: Vector[] = MEADOW_MONSTERS,
  ) {
    for (const at of monsters) this.spawn(at);
  }

  private spawn({ x, y }: Vector) {
    const hp = MONSTER_HP;
    this.monsters.add({ id: this.nextId(), kind: Kind.drowner, x, y, health: 1, hp, maxHp: hp });
  }

  queueStep(player: Player, { x, y }: Vector) {
    player.queue.push({ x, y });
    if (player.queue.length <= MAX_QUEUED_STEPS) return;
    player.queue.shift();
    player.steps++;
  }

  queueShot(player: Player, angle: number) {
    player.shots.push({ angle, step: player.steps + player.queue.length });
    if (player.shots.length > MAX_QUEUED_SHOTS) player.shots.shift();
  }

  tick() {
    this.ticks++;
    this.fired = [];
    while (this.respawns[0] && this.respawns[0].tick <= this.ticks)
      this.spawn((this.respawns.shift() as { at: Vector }).at);
    this.moveProjectiles();
    for (const player of this.players) {
      player.allowance = Math.min(MAX_SAVED_STEPS, player.allowance + 1);
      const perTick = player.weapon.rate / TICKS_PER_SECOND;
      player.charge = Math.min(1 + MAX_SAVED_STEPS * perTick, player.charge + perTick);
      this.shoot(player);
      // One step per tick looks smooth to others. One more may wait, which hides uneven arrival,
      // and only a longer queue is caught up on.
      do {
        const direction = player.queue.shift();
        if (!direction) break;
        Object.assign(player, walk(this.map, player, direction));
        player.allowance--;
        player.steps++;
        this.shoot(player);
      } while (player.queue.length > 1 && player.allowance >= 1);
    }
  }

  /** Fires the waiting shots whose turn has come. */
  private shoot(player: Player) {
    for (;;) {
      const next = player.shots[0];
      if (!next || next.step > player.steps || player.charge < 1) return;
      player.shots.shift();
      player.charge--;
      for (const shot of volley(player.weapon, player, next.angle)) {
        const { damage } = player.weapon;
        const flight = new Flight(this.map, shot);
        this.projectiles.add({ flight, damage, distance: 0, hit: new Set() });
        this.fired.push({ shooter: player, message: { t: 'fired', tick: this.ticks, shot } });
      }
    }
  }

  /** Only monsters can be hit. Players are not even checked, so they cannot hurt each other. */
  private moveProjectiles() {
    if (this.projectiles.size === 0) return;
    const grid = new Grid(this.monsters);
    for (const projectile of this.projectiles) {
      const { flight, damage, distance: from, hit } = projectile;
      const to = Math.min(flight.length, from + flight.shot.speed / TICKS_PER_SECOND);
      projectile.distance = to;
      // One tile more than the radius, because a monster's position is the point under its feet.
      const targets = grid
        .between(flight.at(from), flight.at(to), HIT_RADIUS + 1)
        .filter((monster) => monster.hp > 0 && !hit.has(monster))
        .map((monster) => ({ monster, distance: flight.hit(monster, from, to) ?? Infinity }))
        .filter(({ distance }) => distance < Infinity)
        .sort((a, b) => a.distance - b.distance);
      for (const { monster } of flight.shot.piercing ? targets : targets.slice(0, 1)) {
        hit.add(monster);
        this.damage(monster, damage);
      }
      if (to >= flight.length || (hit.size > 0 && !flight.shot.piercing))
        this.projectiles.delete(projectile);
    }
  }

  private damage(monster: Monster, damage: number) {
    monster.hp = Math.max(0, monster.hp - damage);
    monster.health = monster.hp / monster.maxHp;
    if (monster.hp > 0) return;
    this.monsters.delete(monster);
    this.respawns.push({ tick: this.ticks + RESPAWN_TICKS, at: { x: monster.x, y: monster.y } });
  }

  /** The only objects a player may learn about, including the player. */
  near({ x, y }: Player): EntityState[] {
    return [...this.players, ...this.monsters].filter(
      (other) => Math.abs(other.x - x) <= VIEW.x && Math.abs(other.y - y) <= VIEW.y,
    );
  }

  snapshot(player: Player): Snapshot {
    const { steps, x, y } = player;
    return { t: 'snapshot', tick: this.ticks, steps, x, y, entities: this.near(player) };
  }

  /** The shots of the last tick a player should be told about. */
  firedNear(player: Player): Fired[] {
    if (!player.showsProjectiles) return [];
    return this.fired
      .filter(({ shooter, message: { shot } }) => {
        // A shot from outside the view can fly into it.
        const inView =
          Math.abs(shot.x - player.x) <= VIEW.x + shot.range &&
          Math.abs(shot.y - player.y) <= VIEW.y + shot.range;
        return shooter !== player && inView;
      })
      .map(({ message }) => message);
  }
}

/** All instances in the process. */
export class World {
  readonly instances = new Set<Instance>();
  private lastId = 0;
  private readonly nextId = () => ++this.lastId;

  /** Puts a new player in the first instance with a free place, or in a new one. */
  join() {
    let instance = [...this.instances].find(({ players }) => players.size < INSTANCE_CAPACITY);
    if (!instance) this.instances.add((instance = new Instance(this.nextId)));
    const scatter = () => (Math.random() * 2 - 1) * SPAWN_SPREAD;
    const player: Player = {
      id: this.nextId(),
      kind: Kind.player,
      x: instance.map.width / 2 + scatter(),
      y: instance.map.height / 2 + scatter(),
      queue: [],
      allowance: 0,
      steps: 0,
      health: 1,
      weapon: PICKAXE,
      shots: [],
      charge: 1,
      showsProjectiles: false,
    };
    instance.players.add(player);
    return { instance, player };
  }

  leave(instance: Instance, player: Player) {
    instance.players.delete(player);
    if (instance.players.size === 0) this.instances.delete(instance);
  }

  tick() {
    for (const instance of this.instances) instance.tick();
  }
}
