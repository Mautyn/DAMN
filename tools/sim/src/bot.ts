import {
  CLASS_ITEMS,
  HIT_RADIUS,
  isDungeon,
  isInSight,
  middleOf,
  TICKS_PER_SECOND,
  stride,
  type ClassId,
  type Vector,
} from '@damn/shared';
import { playerStats, shotsPerTick, speedOf } from '../../../apps/server/src/combat.js';
import { tilesToSafety } from '../../../apps/server/src/danger.js';
import { drink } from '../../../apps/server/src/potions.js';
import { nextWeapon } from '../../../apps/server/src/effects.js';
import type { Monster } from '../../../apps/server/src/monsters.js';
import { nextWaypoint } from '../../../apps/server/src/route.js';
import type { Instance, Player } from '../../../apps/server/src/world.js';

/** Plays like a person of average skill, so it also misses, notices things late and gets hit. */
export const AVERAGE = {
  /** Seconds before the bot reacts to a projectile. */
  reaction: 0.25,
  /** Seconds of a monster's walk from which it guesses where the monster is going. */
  tracking: 0.3,
  /** Seconds between two decisions where to go. */
  decision: 0.15,
  /** The part of the projectiles that it notices at all. */
  attention: 0.7,
  /** The typical error of the aim, in radians. */
  aim: 0.05,
  /** The part of its weapon's range from which it likes to fight. */
  distance: 0.75,
  /** The part of the HP below which it heals itself. */
  heals: 0.7,
  /** The part of the HP below which it drinks a potion. */
  drinks: 0.35,
};
export type Skill = typeof AVERAGE;
/** Plays for the first time. */
export const BEGINNER: Skill = {
  ...AVERAGE,
  reaction: 0.4,
  decision: 0.3,
  attention: 0.4,
  aim: 0.12,
};

/** How far ahead it checks whether a projectile will hit, in seconds. */
const FORESIGHT = 0.6;
/** It does not lure the monster farther than this from its home, or the monster would turn back. */
const ARENA = 12;
/** How far it stays from a boss during a rite, in tiles. */
const AWAY = 5.5;
/** How much farther away the strong ones of a group may seem, in tiles, so that the weak die first. */
const WEAK_FIRST = 4;

const ticks = (seconds: number) => Math.round(seconds * TICKS_PER_SECOND);
const distance = (a: Vector, b: Vector) => Math.hypot(a.x - b.x, a.y - b.y);

const unit = ({ x, y }: Vector): Vector => {
  const length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length };
};

/** Standing still and the eight directions of the keyboard. */
const DIRECTIONS: Vector[] = [
  { x: 0, y: 0 },
  ...Array.from({ length: 8 }, (_, i) => ({
    x: Math.cos((i * Math.PI) / 4),
    y: Math.sin((i * Math.PI) / 4),
  })),
];

/** A random number around 0 with a standard deviation of 1. */
const gaussian = () =>
  Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

type Projectile = Instance['projectiles'] extends Set<infer T> ? T : never;

/** Fights all monsters of a place, one after another. Uses only what a player could see and do. */
export class Bot {
  private age = 0;
  private direction: Vector = { x: 0, y: 0 };
  private monster: Monster;
  /** Where the monster was in the last ticks, the oldest first. */
  private seen: Vector[] = [];
  /** When it saw each projectile, or never. */
  private readonly noticed = new Map<Projectile, number>();

  constructor(
    private readonly instance: Instance,
    private readonly player: Player,
    private readonly skill = AVERAGE,
  ) {
    this.monster = this.chooseMonster();
  }

  /** Decides what to do in the next tick. */
  act() {
    const { instance, player, skill } = this;
    this.age++;
    // Between two waves of a well it catches its breath.
    if (instance.monsters.size === 0) return;
    const decides = this.age % ticks(skill.decision) === 0;
    if (decides || !instance.monsters.has(this.monster)) this.turnTo(this.chooseMonster());
    const { monster } = this;
    this.seen.push({ x: monster.x, y: monster.y });
    if (this.seen.length > ticks(skill.tracking) + 1) this.seen.shift();
    for (const projectile of this.noticed.keys())
      if (!instance.projectiles.has(projectile)) this.noticed.delete(projectile);
    for (const projectile of instance.projectiles)
      if (projectile.flight.shot.hostile && !this.noticed.has(projectile))
        this.noticed.set(
          projectile,
          Math.random() < skill.attention ? this.age + ticks(skill.reaction) : Infinity,
        );
    const canSee = isInSight(instance.map, player, monster);
    if (decides) this.direction = this.chooseDirection(canSee);
    instance.queueStep(player, this.direction);

    if (player.hp < skill.drinks * playerStats(player).hp) drink(player, 'health');
    if (player.mana < CLASS_ITEMS[player.class].mana) drink(player, 'mana');
    const target = this.meetingPoint();
    const away = distance(player, target);
    const { range } = nextWeapon(player);
    // The blade of a horn flies farther than the sword.
    const reach = player.class === 'warrior' ? CLASS_ITEMS.warrior.blade.reach : range;
    if (canSee && away <= reach && this.wantsItem())
      instance.queueItem(player, this.spotFor(target));
    if (!canSee || away > range) return;
    // Like the client, it aims at the moment when the weapon is ready.
    if (player.charge + shotsPerTick(player) >= 1) {
      const angle = Math.atan2(target.y - player.y, target.x - player.x);
      instance.queueShot(player, angle + gaussian() * skill.aim);
    }
  }

  /** The nearest of those that are fighting already, or else of the others. */
  private chooseMonster() {
    const cost = (monster: Monster) => {
      const { rank } = monster.species;
      const isStrong = rank === 'leader' || rank === 'miniboss' || rank === 'boss';
      return (
        distance(monster, this.player) +
        (isStrong ? WEAK_FIRST : 0) +
        (monster.state === 'idle' ? 100 : 0) +
        // No turning back and forth between two that are equally close.
        (monster === this.monster ? -1 : 0)
      );
    };
    const [first, ...others] = this.instance.monsters;
    if (!first) throw new Error('Nobody to fight');
    return others.reduce((best, other) => (cost(other) < cost(best) ? other : best), first);
  }

  private turnTo(monster: Monster) {
    if (monster === this.monster) return;
    this.monster = monster;
    this.seen = [];
  }

  /** Where the monster will be after this time if it keeps going as it was seen to. */
  private expected(seconds: number): Vector {
    const [first] = this.seen;
    const { monster } = this;
    if (!first || this.seen.length < 2) return monster;
    // A monster often stops for a moment, so only the mean of its last steps says anything.
    const ahead = (seconds * TICKS_PER_SECOND) / (this.seen.length - 1);
    return {
      x: monster.x + (monster.x - first.x) * ahead,
      y: monster.y + (monster.y - first.y) * ahead,
    };
  }

  /** Where a projectile fired after this many seconds would meet the monster. */
  private meetingPoint(delay = 0) {
    let target: Vector = this.monster;
    // A few rounds are enough, because projectiles are much faster than monsters.
    for (let round = 0; round < 3; round++)
      target = this.expected(delay + distance(this.player, target) / this.player.weapon.speed);
    return target;
  }

  /**
   * Where it uses its item. One that makes it jump does not take it closer to the monster than it
   * likes to fight, because next to a boss nobody can dodge.
   */
  private spotFor(target: Vector): Vector {
    const { player, skill } = this;
    if (player.class !== 'shade') return target;
    const away = distance(player, target);
    const part = Math.max(0, away - player.weapon.range * skill.distance) / (away || 1);
    return {
      x: player.x + (target.x - player.x) * part,
      y: player.y + (target.y - player.y) * part,
    };
  }

  private wantsItem() {
    const { player } = this;
    if (player.item.cooldown > 0) return false;
    // Another effect on a spot works at once, but one around the user only lasts longer.
    if (player.item.active > 0 && CLASS_ITEMS[player.class].range === 0) return false;
    const uses: Partial<Record<ClassId, boolean>> = {
      herbalist: [...this.instance.players].some(
        (other) =>
          !other.isDead &&
          other.hp < this.skill.heals * playerStats(other).hp &&
          distance(other, player) <= CLASS_ITEMS.herbalist.radius,
      ),
      // Hiding from the next hit is worth more than hiding before the fight.
      shade: this.monster.state === 'fight',
    };
    return uses[player.class] ?? true;
  }

  private chooseDirection(canSee: boolean) {
    const { player, monster } = this;
    const { map } = this.instance;
    const speed = speedOf(player);
    const usual = nextWeapon(player).range * this.skill.distance;
    // Next to a boss that nobody can hurt there is nothing to do but to get hit.
    const wanted = monster.stance === 'warded' ? Math.max(usual, AWAY) : usual;
    // Shooting where the monster is now would miss one that backs away.
    const target = this.meetingPoint(FORESIGHT / 2);
    // Behind a wall there is nothing to shoot at, so it walks around it.
    const waypoint = canSee ? null : nextWaypoint(map, player, { x: monster.x, y: monster.y });
    // Someone who follows a monster that backs away does not look at where it came from.
    const arena = Math.max(ARENA, distance(monster, monster.home));
    const threats = [...this.noticed].flatMap(([projectile, from]) =>
      from <= this.age ? [projectile] : [],
    );

    // The rest of the way matters only where something can happen on it.
    const isQuiet = threats.length === 0 && !waypoint && !isDungeon(this.instance.location);
    const foresight = ticks(isQuiet ? FORESIGHT / 2 : FORESIGHT);

    let best = this.direction;
    let lowest = Infinity;
    // Around a corner the eight directions may all lead into the wall.
    const straight = waypoint && { x: waypoint.x - player.x, y: waypoint.y - player.y };
    for (const direction of straight ? [...DIRECTIONS, unit(straight)] : DIRECTIONS) {
      /** Where this leads, tick by tick. */
      const path: Vector[] = [];
      for (let at: Vector = player; path.length < foresight; path.push(at))
        at = stride(map, at, direction, speed);
      const end = path[ticks(FORESIGHT / 2) - 1] ?? player;
      const cost =
        10 * threats.filter((threat) => willHit(threat, path)).length +
        10 * tilesToSafety(map, path.at(-1) ?? player) +
        (waypoint
          ? Math.min(...path.map((at) => distance(at, waypoint)))
          : Math.abs(distance(end, target) - wanted) +
            3 * Math.max(0, distance(end, monster.home) - arena)) +
        // Nobody walks in a perfect pattern.
        0.3 * Math.random();
      if (cost >= lowest) continue;
      lowest = cost;
      best = direction;
    }
    return best;
  }
}

/** Whether a projectile gets too close to someone who walks along this path. */
function willHit({ flight, age }: Projectile, path: Vector[]) {
  for (const [i, at] of path.entries()) {
    const along = flight.distanceAfter((age + i + 1) / TICKS_PER_SECOND);
    if (along >= flight.length) return false;
    // A little more than the radius, because nobody sees it to the pixel.
    if (distance(flight.at(along), middleOf(at)) < HIT_RADIUS + 0.15) return true;
  }
  return false;
}
