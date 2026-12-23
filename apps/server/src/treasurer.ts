import {
  CLASS_STATS,
  isBlocked,
  Kind,
  MONSTER_FREE,
  monsterLevelsAt,
  MONSTERS,
  TICKS_PER_SECOND,
  type EntityState,
  type TileMap,
  type Vector,
} from '@damn/shared';
import { distance, follow, nearest, slide, step, type Monster, type Spawn } from './monsters.js';
import { nextWaypoint } from './route.js';
import { VIEW, type Player } from './world.js';

/**
 * The runaway treasurer: a monster that comes to a player from out of sight, runs away when it is
 * noticed or hit, loses pieces of its loot with its HP and gets away in the end. See docs/GDD.md.
 */

const ticks = (seconds: number) => Math.round(seconds * TICKS_PER_SECOND);

/** Seconds in the Outlands between two treasurers for the same player. */
export const PAUSE = { min: 4 * 60, max: 7 * 60 };
/** Seconds for which he looks for someone. */
const SEARCH = 60;
/** Seconds from the first fright until he gets away. */
export const CHASE = 30;
/** Seconds for which he is seen climbing into his hole, while nothing can hurt him any more. */
const ESCAPE = 0.4;

/** So that every class can catch up with him. */
const SLOWEST = Math.min(...Object.values(CLASS_STATS).flatMap(({ speed }) => speed));
/** He runs a little faster than the slowest class, then gets out of breath, over and over. */
export const SPRINT = { seconds: 2.5, speed: 1.1 * SLOWEST };
export const BREATH = { seconds: 2, speed: 0.35 * SLOWEST };
/** With nobody this close he stands and waits, in tiles, so that a slower player finds him again. */
const CALM = 10;

/** How many times something falls out of his sack, evenly spread over his HP. */
export const PIECES = 4;

/** How far from the player he appears, in tiles. Nearer than where monsters fall asleep. */
const ARRIVAL = { min: 16, max: 25 };
/** Everyone this close to a player shares the same treasurer. */
const COMPANY = 30;

/** Seconds between two decisions where to run. */
const DECISION = 0.25;
const HEADINGS = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);
/** How far he looks for something in the way, in tiles. */
const LOOKOUT = 5;
const LOOKOUT_STEP = 0.4;

export const randomPause = () => ticks(PAUSE.min + Math.random() * (PAUSE.max - PAUSE.min));

interface Run {
  /** Ticks until he gives up looking for someone, or gets away. */
  left: number;
  /** Ticks since the first fright, or null before it. */
  running: number | null;
  /** Where he runs, in radians. */
  heading: number;
  /** How many pieces have fallen out of the sack. */
  spilled: number;
}

interface Place {
  players: ReadonlySet<Player>;
  appear: (home: Spawn) => Monster;
  vanish: (monster: Monster) => void;
}

/** All treasurers of one copy of the Outlands. */
export class Treasurers {
  private readonly runs = new Map<Monster, Run>();

  constructor(
    private readonly map: TileMap,
    /** The starting point, where he never comes. */
    private readonly start: Vector,
    private readonly place: Place,
  ) {}

  /** Brings new ones to the players whose turn has come, and removes those whose time is up. */
  tick() {
    for (const player of this.place.players) {
      if (player.untilTreasurer > 0) player.untilTreasurer--;
      else this.comeTo(player);
    }
    for (const [monster, run] of this.runs) {
      run.left--;
      if (monster.hp === 0) this.runs.delete(monster);
      else if (run.left <= -ticks(ESCAPE)) {
        this.runs.delete(monster);
        this.place.vanish(monster);
      } else if (run.left <= 0) monster.health = 0;
    }
  }

  /** Tries one random spot around the player, so it may take a few ticks. */
  private comeTo(player: Player) {
    if (player.isDead) return;
    const angle = Math.random() * 2 * Math.PI;
    const away = ARRIVAL.min + Math.random() * (ARRIVAL.max - ARRIVAL.min);
    const x = player.x + Math.cos(angle) * away;
    const y = player.y + Math.sin(angle) * away;
    const fromStart = distance({ x, y }, this.start);
    const isSeen = [...this.place.players].some(
      (other) => Math.abs(other.x - x) <= VIEW.x && Math.abs(other.y - y) <= VIEW.y,
    );
    if (isSeen || fromStart < MONSTER_FREE || distance(player, this.start) < MONSTER_FREE) return;
    if (isBlocked(this.map, x, y) || !nextWaypoint(this.map, { x, y }, player)) return;
    const { min, max } = monsterLevelsAt(fromStart);
    const level = min + Math.floor(Math.random() * (max - min + 1));
    this.add({ kind: Kind.treasurer, level, x, y });
    for (const other of this.place.players)
      if (distance(other, player) <= COMPANY) other.untilTreasurer = randomPause();
  }

  add(home: Spawn) {
    const monster = this.place.appear(home);
    this.runs.set(monster, { left: ticks(SEARCH), running: null, heading: 0, spilled: 0 });
    return monster;
  }

  /** Runs one tick of a treasurer. `players` are those he can notice. */
  act(monster: Monster, players: ReadonlySet<EntityState>) {
    const run = this.runs.get(monster);
    if (!run || run.left <= 0) return;
    // What makes other monsters turn against someone only frightens him.
    monster.target = null;
    if (slide(monster, this.map)) return;
    if (run.running === null) {
      if (
        monster.state === 'idle' &&
        !nearest(monster, players, MONSTERS[Kind.treasurer].detection)
      ) {
        const found = nearest(monster, players, Infinity);
        if (found) follow(monster, this.map, found);
        return;
      }
      run.running = 0;
      run.left = ticks(CHASE);
    }
    monster.state = 'flee';
    const threat = nearest(monster, players, CALM);
    if (!threat) return;
    const time = run.running++;
    if (time % ticks(DECISION) === 0) run.heading = this.wayOut(monster, threat, run, time === 0);
    const isSprinting = time % ticks(SPRINT.seconds + BREATH.seconds) < ticks(SPRINT.seconds);
    const { x, y } = monster;
    const ahead = { x: x + Math.cos(run.heading), y: y + Math.sin(run.heading) };
    step(monster, this.map, ahead, (isSprinting ? SPRINT : BREATH).speed);
  }

  /**
   * The direction that leads away from the player, is free and turns as little as possible. Better
   * along the zones than across them, or he would lure players to monsters far above their level.
   */
  private wayOut(from: Vector, threat: Vector, { heading }: Run, isFirst: boolean) {
    const away = Math.atan2(from.y - threat.y, from.x - threat.x);
    const outwards = Math.atan2(from.y - this.start.y, from.x - this.start.x);
    const worth = (angle: number) =>
      this.freeWay(from, angle) / LOOKOUT +
      1.2 * Math.cos(angle - away) -
      0.4 * Math.abs(Math.cos(angle - outwards)) +
      (isFirst ? 0 : 0.6 * Math.cos(angle - heading));
    return HEADINGS.reduce((best, angle) => (worth(angle) > worth(best) ? angle : best));
  }

  /** How far he can run in this direction, up to `LOOKOUT`. */
  private freeWay({ x, y }: Vector, angle: number) {
    let free = 0;
    while (free < LOOKOUT) {
      const next = free + LOOKOUT_STEP;
      if (isBlocked(this.map, x + Math.cos(angle) * next, y + Math.sin(angle) * next)) break;
      free = next;
    }
    return free;
  }

  /** How many pieces the last hit has knocked out of the sack. Whoever kills him gets them all. */
  spilled(monster: Monster) {
    const run = this.runs.get(monster);
    if (!run) return 0;
    const lost = Math.min(PIECES, Math.floor((1 - monster.hp / monster.maxHp) * (PIECES + 1)));
    const pieces = lost - run.spilled;
    run.spilled = lost;
    return pieces;
  }
}
