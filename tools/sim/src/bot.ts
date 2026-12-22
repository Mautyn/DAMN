import {
  CLASS_ITEMS,
  HIT_RADIUS,
  middleOf,
  TICKS_PER_SECOND,
  type ClassId,
  type Vector,
} from '@damn/shared';
import { playerStats, shotsPerTick } from '../../../apps/server/src/combat.js';
import { drink } from '../../../apps/server/src/potions.js';
import type { Monster } from '../../../apps/server/src/monsters.js';
import type { Instance, Player } from '../../../apps/server/src/world.js';

/** Plays like a person of average skill, so it also misses, notices things late and gets hit. */
export const SKILL = {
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

/** How far ahead it checks whether a projectile will hit, in seconds. */
const FORESIGHT = 0.6;
/** It does not lure the monster farther than this from its home, or the monster would turn back. */
const ARENA = 12;

const ticks = (seconds: number) => Math.round(seconds * TICKS_PER_SECOND);
const distance = (a: Vector, b: Vector) => Math.hypot(a.x - b.x, a.y - b.y);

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

/** Fights one monster. Uses only what a player could see and do. */
export class Bot {
  private age = 0;
  private direction: Vector = { x: 0, y: 0 };
  /** Where the monster was in the last ticks, the oldest first. */
  private readonly seen: Vector[] = [];
  /** When it saw each projectile, or never. */
  private readonly noticed = new Map<Projectile, number>();

  constructor(
    private readonly instance: Instance,
    private readonly player: Player,
    private readonly monster: Monster,
  ) {}

  /** Decides what to do in the next tick. */
  act() {
    const { instance, player, monster } = this;
    this.age++;
    this.seen.push({ x: monster.x, y: monster.y });
    if (this.seen.length > ticks(SKILL.tracking) + 1) this.seen.shift();
    for (const projectile of instance.projectiles)
      if (projectile.flight.shot.hostile && !this.noticed.has(projectile))
        this.noticed.set(
          projectile,
          Math.random() < SKILL.attention ? this.age + ticks(SKILL.reaction) : Infinity,
        );

    if (this.age % ticks(SKILL.decision) === 0) this.direction = this.chooseDirection();
    instance.queueStep(player, this.direction);
    if (player.hp < SKILL.drinks * playerStats(player).hp) drink(player, 'health');
    if (player.mana < CLASS_ITEMS[player.class].mana) drink(player, 'mana');

    const target = this.meetingPoint();
    if (distance(player, target) > player.weapon.range) return;
    if (this.wantsItem()) instance.queueItem(player, target);
    // Like the client, it aims at the moment when the weapon is ready.
    if (player.charge + shotsPerTick(player) >= 1) {
      const angle = Math.atan2(target.y - player.y, target.x - player.x);
      instance.queueShot(player, angle + gaussian() * SKILL.aim);
    }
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

  private wantsItem() {
    const { player } = this;
    if (player.item.active > 0 || player.item.cooldown > 0) return false;
    const uses: Partial<Record<ClassId, boolean>> = {
      herbalist: player.hp < SKILL.heals * playerStats(player).hp,
      // Hiding from the next hit is worth more than hiding before the fight.
      shade: this.monster.state === 'fight',
    };
    return uses[player.class] ?? true;
  }

  private chooseDirection() {
    const { player, monster } = this;
    const { speed } = playerStats(player);
    const wanted = player.weapon.range * SKILL.distance;
    // Shooting where the monster is now would miss one that backs away.
    const target = this.meetingPoint(FORESIGHT / 2);
    // Someone who follows a monster that backs away does not look at where it came from.
    const arena = Math.max(ARENA, distance(monster, monster.home));
    const threats = [...this.noticed].flatMap(([projectile, from]) =>
      from <= this.age && this.instance.projectiles.has(projectile) ? [projectile] : [],
    );
    let best = this.direction;
    let lowest = Infinity;
    for (const direction of DIRECTIONS) {
      const after = (seconds: number) => ({
        x: player.x + direction.x * speed * seconds,
        y: player.y + direction.y * speed * seconds,
      });
      const end = after(FORESIGHT / 2);
      const cost =
        10 * threats.filter((threat) => willHit(threat, after)).length +
        Math.abs(distance(end, target) - wanted) +
        3 * Math.max(0, distance(end, monster.home) - arena) +
        // Nobody walks in a perfect pattern.
        0.3 * Math.random();
      if (cost >= lowest) continue;
      lowest = cost;
      best = direction;
    }
    return best;
  }
}

/** Whether a projectile gets too close to someone who moves like this. */
function willHit({ flight, age }: Projectile, after: (seconds: number) => Vector) {
  for (let tick = 1; tick <= ticks(FORESIGHT); tick++) {
    const seconds = tick / TICKS_PER_SECOND;
    const along = flight.distanceAfter(age / TICKS_PER_SECOND + seconds);
    if (along >= flight.length) return false;
    // A little more than the radius, because nobody sees it to the pixel.
    if (distance(flight.at(along), middleOf(after(seconds))) < HIT_RADIUS + 0.15) return true;
  }
  return false;
}
