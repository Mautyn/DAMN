import type { EntityState } from '@damn/shared';
import { TICKS_PER_SECOND } from './loop.js';

/** Tiles per second. Classes with their own speeds arrive in M3. */
const PLAYER_SPEED = 6;
/** How many players fit in one copy of a location. The next ones go to another copy. */
export const INSTANCE_CAPACITY = 60;
/** Half of the area sent to a client, in tiles. A little more than a landscape screen shows. */
export const VIEW = { x: 22, y: 15 };
const SPAWN_SPREAD = 1;

export interface Player extends EntityState {
  /** Wanted direction, at most 1 long. */
  direction: { x: number; y: number };
}

/** One separate copy of a location. Players in different instances never meet. */
export class Instance {
  readonly players = new Set<Player>();

  constructor(
    readonly width = 64,
    readonly height = 64,
  ) {}

  tick() {
    const step = PLAYER_SPEED / TICKS_PER_SECOND;
    for (const player of this.players) {
      player.x = clamp(player.x + player.direction.x * step, 0, this.width);
      player.y = clamp(player.y + player.direction.y * step, 0, this.height);
    }
  }

  /** The only objects a player may learn about, including the player. */
  near({ x, y }: Player): Player[] {
    return [...this.players].filter(
      (other) => Math.abs(other.x - x) <= VIEW.x && Math.abs(other.y - y) <= VIEW.y,
    );
  }
}

/** All instances in the process. */
export class World {
  readonly instances = new Set<Instance>();
  private lastId = 0;

  /** Puts a new player in the first instance with a free place, or in a new one. */
  join() {
    let instance = [...this.instances].find(({ players }) => players.size < INSTANCE_CAPACITY);
    if (!instance) this.instances.add((instance = new Instance()));
    const scatter = () => (Math.random() * 2 - 1) * SPAWN_SPREAD;
    const player: Player = {
      id: ++this.lastId,
      x: instance.width / 2 + scatter(),
      y: instance.height / 2 + scatter(),
      direction: { x: 0, y: 0 },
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

/** Shortens a direction to length 1, so that walking diagonally is not faster. */
export function limitDirection(x: number, y: number) {
  const length = Math.max(1, Math.hypot(x, y));
  return { x: x / length, y: y / length };
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
