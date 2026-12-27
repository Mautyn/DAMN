import type { Vector } from '@damn/shared';
import type { Bag } from './bags.js';
import { BURSTS } from './bursts.js';
import type { Particles } from './particles.js';

/** What someone looks like who was hit or has died. */
export interface Body {
  /** The point on the ground under the middle of the body, in tiles. */
  at: Vector;
  /** How high above it the middle of the picture is, in tiles. */
  height: number;
  /** The width of the picture, in tiles. */
  size: number;
  colours: readonly string[];
}

/** Quick hits on the same monster throw chips only this often, in seconds. */
const HIT_INTERVAL = 0.09;
/** Someone this big dies in several blows, which come this long one after another. */
export const HUGE = 3;
const BLOWS = 6;
const BLOW_SECONDS = 0.13;
const BLOW_SCALE = 1.6;
/** One blow that kills this many monsters gets a burst of its own. */
const TRIPLE = 3;
/** Seconds between two glimmers of a bag, by the rarest item in it. */
const GLIMMERS = {
  basic: null,
  rare: { burst: BURSTS.rareGlimmer, seconds: 0.35 },
  collector: { burst: BURSTS.collectorGlimmer, seconds: 0.09 },
} as const;
/** Bags farther away than this are not on the screen, in tiles. */
const SIGHT = 14;

/** Throws particles for whatever happens in a fight. */
export function createFightParticles(
  particles: Pick<Particles, 'burst'>,
  /** One blow of the player has killed at least three monsters. */
  onTriple: () => void,
) {
  let time = 0;
  /** When each monster was last seen losing chips. */
  let hits = new Map<number, number>();
  /** What still has to happen, such as the later blows of the death of a boss. */
  let later: { time: number; run: () => void }[] = [];
  /** Where the player has killed monsters since the last frame. One blow kills them together. */
  let kills: Vector[] = [];
  let bags: readonly Bag[] = [];
  /** The IDs of what lies on the ground. Unknown until the first list. */
  let drops: Set<number> | null = null;

  function explode({ at, height, colours }: Body, scale: number) {
    particles.burst(at, BURSTS.death, { height, colours, scale });
    particles.burst(at, BURSTS.dust, { scale });
  }

  function celebrate(spots: Vector[]) {
    const middle = (axis: 'x' | 'y') =>
      spots.reduce((sum, spot) => sum + spot[axis], 0) / spots.length;
    particles.burst({ x: middle('x'), y: middle('y') }, BURSTS.triple);
    onTriple();
  }

  return {
    /** The player has hurt this monster. `heading` is away from the player, in the world. */
    hit(id: number, { at, height, colours }: Body, heading: number) {
      if (time - (hits.get(id) ?? -Infinity) < HIT_INTERVAL) return;
      hits.set(id, time);
      particles.burst(at, BURSTS.hit, { heading, height, colours });
    },

    /** A monster has died. `heir` is the player who gets the XP for it, if it is this one. */
    death(id: number, body: Body, heir?: () => Vector | undefined) {
      hits.delete(id);
      if (heir) kills.push(body.at);
      const { at, height, size } = body;
      const isHuge = size >= HUGE;
      if (isHuge)
        for (let i = 0; i < BLOWS; i++) {
          const angle = i * 2.4;
          const away = size / 3;
          const spot = { x: at.x + Math.cos(angle) * away, y: at.y + Math.sin(angle) * away };
          later.push({
            time: time + i * BLOW_SECONDS,
            run: () => explode({ ...body, at: spot }, BLOW_SCALE),
          });
        }
      later.push({
        time: isHuge ? time + BLOWS * BLOW_SECONDS : time,
        run: () => {
          explode(body, size);
          // Denser in the middle.
          if (isHuge) explode(body, size / 2);
          if (heir) particles.burst(at, BURSTS.xp, { height, scale: size, target: heir });
        },
      });
    },

    /** The player shoots from this point. */
    launch(at: Vector, height: number, heading: number, colour: string) {
      particles.burst(at, BURSTS.launch, { height, heading, colours: [colour] });
    },

    /** A projectile that flew this way has hit something. */
    splinters(at: Vector, height: number, heading: number, colour: string, alpha: number) {
      const back = { heading: heading + Math.PI, height, colours: [colour], alpha };
      particles.burst(at, BURSTS.splinters, back);
    },

    /** Leaves one block of the trail of a projectile. */
    trail(at: Vector, height: number, colour: string, alpha: number) {
      particles.burst(at, BURSTS.trail, { height, colours: [colour], alpha });
    },

    levelUp(at: Vector) {
      particles.burst(at, BURSTS.levelUp);
    },

    /** Takes over the list of all bags on the ground. */
    receive(list: readonly Bag[]) {
      const before = drops;
      bags = list;
      drops = new Set(list.flatMap(({ items }) => items.map(({ id }) => id)));
      // Those that already lay there are not news.
      if (!before) return;
      for (const { at, rarity, items } of list)
        if (rarity !== 'basic' && items.some(({ id }) => !before.has(id)))
          particles.burst(at, BURSTS[rarity]);
    },

    /** Forgets everything, for another place. */
    clear() {
      hits = new Map();
      later = [];
      kills = [];
      bags = [];
      drops = null;
    },

    /** Advances by a frame. `player` is where the player stands. */
    update(seconds: number, player: Vector) {
      const before = time;
      time += seconds;
      if (kills.length >= TRIPLE) celebrate(kills);
      kills = [];
      const due = later.filter((one) => one.time <= time);
      later = later.filter((one) => one.time > time);
      for (const { run } of due) run();
      for (const { at, rarity } of bags) {
        const glimmer = GLIMMERS[rarity];
        if (!glimmer || Math.hypot(at.x - player.x, at.y - player.y) > SIGHT) continue;
        const isDue = Math.floor(time / glimmer.seconds) > Math.floor(before / glimmer.seconds);
        if (isDue) particles.burst(at, glimmer.burst);
      }
    },
  };
}
