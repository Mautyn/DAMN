import {
  CHARGE_SPEED,
  CHARGE_WARNING,
  isBlocked,
  isInSight,
  LEADING_LEVEL,
  monsterHp,
  MONSTERS,
  riteOf,
  TICKS_PER_SECOND,
  walk,
  WAVE,
  windupOf,
  type Attack,
  type EntityState,
  type MonsterKind,
  type Phase,
  type Species,
  type TileMap,
  type Vector,
  type Volley,
} from '@damn/shared';
import type { Lair } from './lairs.js';
import type { Crown } from './nemesis.js';
import { isClear, nextWaypoint } from './route.js';

/** How long a killed monster is gone, unless it never comes back. */
export const RESPAWN_TICKS = 3 * 60 * TICKS_PER_SECOND;
/** How far from its spawn point an idle monster wanders, in tiles. */
export const WANDER_RADIUS = 3;
const WANDER_SPEED = 0.5;
/** Seconds between two walks of an idle monster. */
const REST = { min: 1, max: 4 };
/** Seconds between noticing that a player is in range and the first attack. */
const REACTION = 0.3;
/** Seconds without attacks when a monster changes its way of fighting. */
const CHANGE = 1.2;
/** Seconds without attacks after a leap. */
const LANDING = 0.7;
/** The part of the full HP that comes back each second to a monster that is not fighting. */
export const HEALING = 0.02;
/** Seconds after the last hit before the healing starts. */
export const HEALING_DELAY = 5;
/**
 * On its way home a monster turns against whoever hits it only within this part of its leash.
 * Farther away it would run into the end of the leash again at once.
 */
const TURNING_BACK = 0.5;
/** How far apart the members of a group stand while they fight, in tiles. */
const PERSONAL_SPACE = 1;
/** Seconds between two searches for the way. */
const ROUTE_INTERVAL = 0.25;
/** How far from its favourite distance a monster fights without moving, in tiles. */
const TOLERANCE = 1;
/**
 * The part of its speed at which a monster backs away. At full speed it would reach the end of its
 * leash and heal at home before anyone with a short weapon could kill it.
 */
const BACKING_SPEED = 0.4;
/** How fast a boss gets to the middle for a rite, in tiles per second. */
const GATHERING_SPEED = 11;
/** How much of the speed of a target, as seen in the last tick, counts for where it is going. */
const ATTENTION = 0.3;
/** Whoever moves farther than this in one tick has not walked there, in tiles. */
const JUMP = 2;
/** The longest flight for which a monster guesses where its target will be, in seconds. */
const MAX_LEAD = 1;

const ticks = (seconds: number) => Math.round(seconds * TICKS_PER_SECOND);
export const distance = (a: Vector, b: Vector) => Math.hypot(a.x - b.x, a.y - b.y);

/** A place where a monster appears. */
export interface Spawn extends Vector {
  kind: MonsterKind;
  level: number;
  /** The building it lives in, if any. */
  lair?: Lair;
  /** Monsters of a map with the same number belong to one group. */
  group?: number;
  /** Whether it climbed out of a well that overflows. Then it never comes back. */
  overflow?: boolean;
  /** Whether it lives in a dungeon, where monsters are tougher the higher their level is. */
  isInDungeon?: boolean;
  /** Whether a boss called it. Then it is as strong as a minion, because it is a part of that fight. */
  isHelper?: boolean;
  /** Whether its death opens the way out of a dungeon. */
  isBoss?: boolean;
  /** The multiplier of its speed under a curse. */
  haste?: number;
}

export interface Charge {
  from: Vector;
  to: Vector;
  /** Ticks until it starts to run. */
  warning: number;
  /** What it does where it stops. */
  attack: Attack;
}

export interface Monster extends EntityState {
  kind: MonsterKind;
  species: Species;
  level: number;
  hp: number;
  maxHp: number;
  /** Everyone who hurt it since it was last at full health, and so earns XP for it. */
  attackers: Set<EntityState>;
  /** Where it appeared and returns to. */
  home: Spawn;
  /** The living members of its group, itself included. Those living alone share nothing. */
  group: Set<Monster>;
  /** Only a runaway flees, and it does nothing else but idle before that. */
  state: 'idle' | 'chase' | 'fight' | 'return' | 'flee';
  /** The player it chases or fights. */
  target: EntityState | null;
  /** Where an idle monster is walking to. */
  stroll: Vector | null;
  /** Ticks until the next stroll. */
  rest: number;
  /** Where it walks right now on its way around the walls, and for how many more ticks. */
  route: { waypoint: Vector | null; ticks: number };
  /** The index in `species.phases`, or -1 before the first of them. */
  phase: number;
  /** The index of the next attack in the pattern. */
  attack: number;
  /** Ticks until the next attack. */
  wait: number;
  /** Whether it shows that it is about to attack, see `windupOf`. */
  isWindingUp: boolean;
  /** Whether its next volley goes to where the target will be. */
  leads: boolean;
  /** Its target in the last tick, and how fast that goes, in tiles per second. */
  watched: { target: EntityState | null; at: Vector; velocity: Vector };
  /** Ticks until its wounds start to heal. */
  sore: number;
  /** Where it is about to run or runs, until it gets there. */
  charge: Charge | null;
  /** The multiplier of its speed, below 1 when something slows it. */
  pace: number;
  /** Where something is pushing it, as a vector of length 1, and for how many more ticks. */
  pushed: Vector & { ticks: number };
  /**
   * Only for bosses, see `RiteRun`: during a rite it stands in the middle of its arena and nobody
   * can hurt it, and after one it does nothing at all.
   */
  stance: 'warded' | 'spent' | null;
  /** The share of damage it takes on top of the usual, for this many ticks. */
  exposed: { share: number; ticks: number };
  /** Only a nemesis has one, see `Nemeses`. */
  crown: Crown | null;
}

/** The rank that decides how strong a monster is, see `monsterHp` and `monsterDamage`. */
export const rankOf = ({ species, home }: Pick<Monster, 'species' | 'home'>) =>
  home.isHelper ? 'minion' : species.rank;

const randomRest = () => ticks(REST.min + Math.random() * (REST.max - REST.min));

/** Creates a monster at home and adds it to its group. */
export function createMonster(id: number, home: Spawn, group = new Set<Monster>()): Monster {
  const { kind, level, isInDungeon } = home;
  const species = MONSTERS[kind];
  const hp = monsterHp(species.hp, level, rankOf({ species, home }), isInDungeon);
  const monster: Monster = {
    id,
    kind,
    species,
    level,
    x: home.x,
    y: home.y,
    health: 1,
    hp,
    maxHp: hp,
    attackers: new Set(),
    home,
    group,
    state: 'idle',
    target: null,
    stroll: null,
    rest: randomRest(),
    route: { waypoint: null, ticks: 0 },
    phase: -1,
    attack: 0,
    wait: 0,
    isWindingUp: false,
    // Not all of a group at the same time.
    leads: id % 2 === 0,
    watched: { target: null, at: { x: 0, y: 0 }, velocity: { x: 0, y: 0 } },
    sore: 0,
    charge: null,
    pace: 1,
    pushed: { x: 0, y: 0, ticks: 0 },
    stance: null,
    exposed: { share: 0, ticks: 0 },
    crown: null,
  };
  group.add(monster);
  return monster;
}

function enter(monster: Monster, state: Monster['state']) {
  monster.state = state;
  monster.stroll = null;
  monster.route = { waypoint: null, ticks: 0 };
}

/** Makes a monster chase someone, and the idle members of its group with it. */
export function pursue(monster: Monster, target: EntityState) {
  monster.target = target;
  enter(monster, 'chase');
  for (const mate of monster.group) if (mate.state === 'idle') pursue(mate, target);
}

/**
 * Makes a monster go after whoever hit it, also from beyond its detection range, unless the
 * attacker is hidden.
 */
export function provoke(monster: Monster, attacker: EntityState, hidden = false) {
  monster.attackers.add(attacker);
  monster.sore = ticks(HEALING_DELAY);
  if (monster.species.rank === 'runaway') monster.state = 'flee';
  if (hidden) return;
  const { state, home, species } = monster;
  const isNearHome = distance(monster, home) <= species.leash * TURNING_BACK;
  if (state === 'idle' || (state === 'return' && isNearHome)) pursue(monster, attacker);
}

/** Makes a monster go after this player instead of anyone else, unless it is on its way home. */
export function lure(monster: Monster, player: EntityState) {
  if (monster.state === 'return') return;
  monster.attackers.add(player);
  if (monster.state === 'idle') pursue(monster, player);
  else monster.target = player;
}

/** Makes a monster stop and look around for this many ticks, because its target has vanished. */
export function lose(monster: Monster, ticks: number) {
  if (monster.state === 'return' || monster.stance) return;
  monster.target = null;
  enter(monster, 'idle');
  monster.rest = ticks;
}

/** Whether nothing can push or hold it. */
const isHeavy = ({ species: { rank } }: Monster) => rank === 'boss' || rank === 'miniboss';

/**
 * Keeps a monster in place without attacking, unless it is too heavy or on its way from a wave.
 * Returns whether it worked.
 */
export function hold(monster: Monster, ticks: number) {
  const { x, y } = monster.pushed;
  if (isHeavy(monster) || (monster.pushed.ticks > 0 && (x !== 0 || y !== 0))) return false;
  monster.pushed = { x: 0, y: 0, ticks };
  return true;
}

/** Makes a monster take more damage for a while. A weaker effect never replaces a stronger one. */
export function expose(monster: Monster, share: number, ticks: number) {
  if (monster.exposed.ticks === 0 || share >= monster.exposed.share)
    monster.exposed = { share, ticks };
}

/** What a monster does when it dies under the curse of the last breath, with projectiles of its own. */
const LAST_BREATH = { projectiles: 8, damage: 10, speed: 4.5, range: 4.5 };

/** The ring that bursts out of a monster when it dies under the curse of the last breath. */
export function lastBreath({ species: { pattern } }: Monster): Volley | null {
  const [first] = pattern;
  if (!first) return null;
  const { look, piercing, hostile } = first;
  const spread = (2 * Math.PI) / LAST_BREATH.projectiles;
  return { look, piercing, hostile, spread, ...LAST_BREATH };
}

/** The multiplier of the damage a monster takes. */
export const damageTakenBy = ({ exposed }: Monster) => (exposed.ticks > 0 ? 1 + exposed.share : 1);

/** Pushes a monster away from a spot, unless it is too heavy. That alone does not rouse it. */
export function push(monster: Monster, from: Vector) {
  if (isHeavy(monster)) return;
  const away = distance(monster, from);
  // On the very same spot each of them picks its own direction.
  const direction =
    away > 0
      ? { x: (monster.x - from.x) / away, y: (monster.y - from.y) / away }
      : { x: Math.cos(monster.id), y: Math.sin(monster.id) };
  monster.pushed = { ...direction, ticks: ticks(WAVE.seconds) };
}

/**
 * Runs one tick of what wears off by itself. Healing is a part of it, which a fight or a chase stops. At full health the monster forgets who
 * hurt it.
 */
export function recover(monster: Monster) {
  if (monster.sore > 0) monster.sore--;
  if (monster.exposed.ticks > 0) monster.exposed.ticks--;
  const { state, hp, maxHp, sore, stance } = monster;
  if (hp === maxHp || sore > 0 || stance || (state !== 'idle' && state !== 'return')) return;
  monster.hp = Math.min(maxHp, hp + (maxHp * HEALING) / TICKS_PER_SECOND);
  monster.health = monster.hp / maxHp;
  if (monster.hp < maxHp) return;
  monster.attackers.clear();
  monster.phase = -1;
}

/** Moves a monster that something pushes or holds. Returns whether anything does. */
export function slide(monster: Monster, map: TileMap) {
  if (monster.pushed.ticks === 0) return false;
  monster.pushed.ticks--;
  Object.assign(monster, walk(map, monster, monster.pushed, WAVE.push / WAVE.seconds));
  // The way it knew started somewhere else.
  monster.route = { waypoint: null, ticks: 0 };
  return true;
}

/** Runs one tick of a monster. Returns the attack it makes, if any. */
export function act(monster: Monster, map: TileMap, players: ReadonlySet<EntityState>) {
  const attack = behave(monster, map, players);
  const { state, pushed } = monster;
  // Whatever interrupts it makes it start the warning again.
  if (pushed.ticks > 0 || (state !== 'fight' && state !== 'return')) monster.isWindingUp = false;
  return attack;
}

function behave(
  monster: Monster,
  map: TileMap,
  players: ReadonlySet<EntityState>,
): { volley: Attack; angle: number } | null {
  const { species, home } = monster;
  const { pattern, stands, central } = changePhase(monster);
  if (monster.wait > 0) monster.wait--;
  if (monster.stance) {
    if (monster.stance === 'warded') step(monster, map, home, GATHERING_SPEED);
    return null;
  }
  if (monster.charge) return runCharge(monster, monster.charge, map);

  if (slide(monster, map)) return null;

  if (monster.state === 'return') {
    goHome(monster, map);
    return shootOnTheWay(monster, map, players, pattern);
  }

  if (monster.target && hasEscaped(monster, monster.target, players)) monster.target = null;
  // Someone else may be close enough to go on with.
  if (!monster.target) {
    const found = nearest(monster, players, species.detection);
    if (found) pursue(monster, found);
  }
  const { target } = monster;
  if (!target) {
    // Idle and away from home is only a monster that lost its target. After a while it gives up.
    const isAway = distance(monster, home) > WANDER_RADIUS + 0.01;
    const givesUp = isAway && monster.rest <= 0;
    if (monster.state === 'idle' && !givesUp) wander(monster, map);
    else enter(monster, 'return');
    return null;
  }
  if (distance(monster, home) > species.leash) {
    monster.target = null;
    enter(monster, 'return');
    return null;
  }

  watch(monster, target);
  const away = distance(monster, target);
  const reach = central ? Infinity : Math.min(...pattern.map(({ range }) => range));
  const canAttack = central || isInSight(map, monster, target);
  if (monster.state === 'chase' && canAttack && (central || away <= species.distance)) {
    enter(monster, 'fight');
    monster.wait = Math.max(monster.wait, ticks(REACTION));
  } else if (monster.state === 'fight' && (!canAttack || away > reach)) {
    enter(monster, 'chase');
  }

  if (stands && monster.state === 'fight') {
    // Otherwise stays where it is.
    if (central && distance(monster, home) > 0.01) follow(monster, map, home);
  } else if (monster.state === 'chase' || away > species.distance + TOLERANCE) {
    follow(monster, map, target);
  } else if (away < species.distance - TOLERANCE) {
    // Straight away from the player, or to the right when they stand on the same spot.
    const x = away > 0 ? monster.x - target.x : 1;
    const to = { x: monster.x + x, y: monster.y + monster.y - target.y };
    step(monster, map, to, species.speed * BACKING_SPEED);
  } else {
    makeRoom(monster, map);
  }

  const volley = pattern[monster.attack];
  if (monster.state !== 'fight' || !volley || !isReady(monster)) return null;
  prepareNext(monster, pattern, volley.pause);
  if (volley.charge) {
    const aim = angleTo(monster, target);
    const { x, y } = monster;
    const warning = ticks(CHARGE_WARNING);
    monster.charge = { from: { x, y }, to: endOfRun(map, monster, aim), warning, attack: volley };
    return null;
  }
  return aimAt(monster, volley.fixed ? target : foresee(monster, target, volley), volley);
}

/**
 * Runs one tick of the warning before an attack. Returns whether the attack comes now. The warning
 * is a part of the pause, so it only delays the attack of a monster that was interrupted.
 */
function isReady(monster: Monster) {
  const windup = ticks(windupOf(monster.species));
  if (!monster.isWindingUp && windup > 0) {
    if (monster.wait > windup) return false;
    monster.isWindingUp = true;
    monster.wait = windup;
  }
  return monster.wait <= 0;
}

/** Keeps an eye on where the target is going. */
function watch(monster: Monster, target: EntityState) {
  const { watched } = monster;
  const { x, y } = target;
  const isKnown = watched.target === target && distance(watched.at, target) <= JUMP;
  const seen = (now: number, before: number, speed: number) =>
    isKnown ? speed + ATTENTION * ((now - before) * TICKS_PER_SECOND - speed) : 0;
  const { at, velocity } = watched;
  monster.watched = {
    target,
    at: { x, y },
    velocity: { x: seen(x, at.x, velocity.x), y: seen(y, at.y, velocity.y) },
  };
}

/**
 * Where to aim this volley. In the harder dungeons every other one goes to where the target will be
 * if it keeps going, so that running around a monster is not enough. Bosses and their helpers do
 * without it, because they fill the arena.
 */
function foresee(monster: Monster, target: Vector, { speed }: Attack): Vector {
  const { level, home, species, watched } = monster;
  const isBossFight = species.rank === 'boss' || home.isHelper;
  if (!home.isInDungeon || level < LEADING_LEVEL || isBossFight) return target;
  monster.leads = !monster.leads;
  if (!monster.leads) return target;
  const seconds = Math.min(MAX_LEAD, distance(monster, target) / speed);
  const { x, y } = watched.velocity;
  return { x: target.x + x * seconds, y: target.y + y * seconds };
}

/**
 * Lets a monster on its way home attack the closest player it can reach and see, without stopping
 * or turning back. It leaves out charges, which would take it away from home.
 */
function shootOnTheWay(
  monster: Monster,
  map: TileMap,
  players: ReadonlySet<EntityState>,
  pattern: Attack[],
) {
  const volley = pattern[monster.attack];
  const isSoon = monster.wait <= ticks(windupOf(monster.species));
  if (monster.state !== 'return' || !volley || !isSoon) return null;
  if (volley.charge) {
    if (monster.wait <= 0) prepareNext(monster, pattern, 0);
    return null;
  }
  const target = nearest(monster, players, volley.range, map);
  if (!target) monster.isWindingUp = false;
  if (!target || !isReady(monster)) return null;
  prepareNext(monster, pattern, volley.pause);
  return aimAt(monster, target, volley);
}

/** Moves on to the next attack of the pattern, which comes after this many seconds. */
function prepareNext(monster: Monster, pattern: Attack[], pause: number) {
  monster.wait = ticks(pause);
  // Attacks in quick succession share one warning.
  monster.isWindingUp = monster.isWindingUp && monster.wait <= ticks(windupOf(monster.species));
  monster.attack = (monster.attack + 1) % pattern.length;
}

const angleTo = (from: Vector, to: Vector) => Math.atan2(to.y - from.y, to.x - from.x);

const aimAt = (monster: Monster, target: Vector, volley: Attack) => ({
  volley,
  angle: (volley.fixed ? 0 : angleTo(monster, target)) + (volley.turn ?? 0),
});

/** The last point before something stands in the way. */
function endOfRun(map: TileMap, { x, y }: Vector, angle: number): Vector {
  const step = 0.1;
  const at = (i: number) => ({
    x: x + Math.cos(angle) * step * i,
    y: y + Math.sin(angle) * step * i,
  });
  let i = 0;
  for (let next = at(1); !isBlocked(map, next.x, next.y); next = at(i + 1)) i++;
  return at(i);
}

/** Runs one tick of a charge. At its end comes the volley, in the direction of the run. */
function runCharge(monster: Monster, charge: Charge, map: TileMap) {
  if (charge.warning > 0) {
    charge.warning--;
    return null;
  }
  const { from, to, attack } = charge;
  step(monster, map, to, CHARGE_SPEED);
  if (distance(monster, to) > 0.01) return null;
  monster.charge = null;
  monster.wait = ticks(attack.pause);
  const angle = attack.fixed ? 0 : Math.atan2(to.y - from.y, to.x - from.x);
  return { volley: attack, angle: angle + (attack.turn ?? 0) };
}

/** Moves a monster that is fighting to another place at once, where it starts its attacks again. */
export function leap(monster: Monster, { x, y }: Vector) {
  if (monster.state !== 'chase' && monster.state !== 'fight') return;
  Object.assign(monster, { x, y, attack: 0, wait: Math.max(monster.wait, ticks(LANDING)) });
  monster.route = { waypoint: null, ticks: 0 };
}

/** Puts a monster back at home as if nobody had ever fought it. */
export function reset(monster: Monster) {
  Object.assign(monster, createMonster(monster.id, monster.home), { group: monster.group });
}

/**
 * The HP below which nothing takes a monster yet: a boss stops where its next phase begins, so
 * that not even the strongest players skip a rite.
 */
export function leastHp({ kind, species, phase, maxHp }: Monster) {
  const next = species.phases?.[phase + 1];
  return next && riteOf(kind, phase + 1) ? next.below * maxHp : 0;
}

/**
 * Finds how the monster fights with the HP it has now. One that has healed a little does not go
 * back to an earlier phase, or a boss would repeat its rite.
 */
function changePhase(monster: Monster): Omit<Phase, 'below'> {
  const { pattern, phases = [] } = monster.species;
  const reached = phases.findLastIndex(({ below }) => monster.hp <= below * monster.maxHp);
  const phase = Math.max(reached, monster.phase);
  if (phase !== monster.phase) {
    monster.phase = phase;
    monster.attack = 0;
    monster.charge = null;
    monster.wait = ticks(CHANGE);
  }
  return phases[phase] ?? { pattern };
}

const hasEscaped = (monster: Monster, target: EntityState, players: ReadonlySet<EntityState>) =>
  !players.has(target) || distance(monster, target) > monster.species.giveUp;

/** The closest player within this range, and with a map only one that no wall hides. */
export function nearest(
  monster: Monster,
  players: ReadonlySet<EntityState>,
  range: number,
  map?: TileMap,
) {
  let found: EntityState | null = null;
  let closest = range;
  for (const player of players) {
    const away = distance(monster, player);
    if (away > closest || (map && !isInSight(map, monster, player))) continue;
    found = player;
    closest = away;
  }
  return found;
}

/** Walks straight towards a point for one tick, but not past it. */
export function step(monster: Monster, map: TileMap, to: Vector, speed: number) {
  const pace = speed * monster.pace * (monster.home.haste ?? 1);
  const length = pace / TICKS_PER_SECOND;
  if (length === 0) return;
  const direction = { x: (to.x - monster.x) / length, y: (to.y - monster.y) / length };
  Object.assign(monster, walk(map, monster, direction, pace));
}

/** Walks towards a point around the walls. Returns false when there is no way. */
export function follow(monster: Monster, map: TileMap, to: Vector) {
  const { route, species } = monster;
  const arrived = route.waypoint && distance(monster, route.waypoint) < 0.01;
  if (route.ticks <= 0 || arrived) {
    // Copied, because a player moves on and this is where it was seen.
    const waypoint = nextWaypoint(map, monster, { x: to.x, y: to.y });
    monster.route = { waypoint, ticks: ticks(ROUTE_INTERVAL) };
  }
  monster.route.ticks--;
  if (!monster.route.waypoint) return false;
  step(monster, map, monster.route.waypoint, species.speed);
  return true;
}

function goHome(monster: Monster, map: TileMap) {
  const { home } = monster;
  // Without a way back it would be stuck for good, so then it simply appears at home.
  if (!follow(monster, map, home)) Object.assign(monster, { x: home.x, y: home.y });
  if (distance(monster, home) >= 0.01) return;
  enter(monster, 'idle');
  // Those who only drew it away without hurting it.
  if (monster.hp === monster.maxHp) monster.attackers.clear();
}

/** Steps aside from the members of the group that stand too close, so that each can be seen. */
function makeRoom(monster: Monster, map: TileMap) {
  let x = 0;
  let y = 0;
  for (const mate of monster.group) {
    if (mate === monster || distance(mate, monster) >= PERSONAL_SPACE) continue;
    x += monster.x - mate.x;
    y += monster.y - mate.y;
    // On the very same spot each of them picks its own direction.
    if (mate.x === monster.x && mate.y === monster.y) {
      x += Math.cos(monster.id);
      y += Math.sin(monster.id);
    }
  }
  if (x === 0 && y === 0) return;
  step(monster, map, { x: monster.x + x, y: monster.y + y }, monster.species.speed * WANDER_SPEED);
}

function wander(monster: Monster, map: TileMap) {
  if (monster.stroll) {
    step(monster, map, monster.stroll, monster.species.speed * WANDER_SPEED);
    if (distance(monster, monster.stroll) > 0.01) return;
    monster.stroll = null;
    monster.rest = randomRest();
  }
  if (--monster.rest > 0) return;
  const angle = Math.random() * 2 * Math.PI;
  const away = Math.random() * WANDER_RADIUS;
  const { x, y } = monster.home;
  const to = { x: x + Math.cos(angle) * away, y: y + Math.sin(angle) * away };
  // With something in the way it tries another place in the next tick.
  if (isClear(map, monster, to)) monster.stroll = to;
}
