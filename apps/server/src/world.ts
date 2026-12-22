import { walk, type EntityState, type Snapshot, type TileMap, type Vector } from '@damn/shared';
import { createMeadow } from './meadow.js';

/** How many players fit in one copy of a location. The next ones go to another copy. */
export const INSTANCE_CAPACITY = 60;
/** Half of the area sent to a client, in tiles. A little more than a landscape screen shows. */
export const VIEW = { x: 22, y: 15 };
const SPAWN_SPREAD = 1;
/** Steps a player can catch up on after a network hiccup. More would let cheaters jump. */
export const MAX_SAVED_STEPS = 5;
/** Older steps of a player who sends more than time allows are dropped. */
export const MAX_QUEUED_STEPS = 10;

export interface Player extends EntityState {
  /** Directions of the steps still to be taken, oldest first. */
  queue: Vector[];
  /** How many steps time allows right now. Each tick adds one, so nobody can walk faster. */
  allowance: number;
  /** Steps received and already taken or dropped. */
  steps: number;
}

/** One separate copy of a location. Players in different instances never meet. */
export class Instance {
  readonly players = new Set<Player>();
  private ticks = 0;

  constructor(readonly map: TileMap = createMeadow()) {}

  queueStep(player: Player, { x, y }: Vector) {
    player.queue.push({ x, y });
    if (player.queue.length <= MAX_QUEUED_STEPS) return;
    player.queue.shift();
    player.steps++;
  }

  tick() {
    this.ticks++;
    for (const player of this.players) {
      player.allowance = Math.min(MAX_SAVED_STEPS, player.allowance + 1);
      // One step per tick looks smooth to others. One more may wait, which hides uneven arrival,
      // and only a longer queue is caught up on.
      do {
        const direction = player.queue.shift();
        if (!direction) break;
        Object.assign(player, walk(this.map, player, direction));
        player.allowance--;
        player.steps++;
      } while (player.queue.length > 1 && player.allowance >= 1);
    }
  }

  /** The only objects a player may learn about, including the player. */
  near({ x, y }: Player): Player[] {
    return [...this.players].filter(
      (other) => Math.abs(other.x - x) <= VIEW.x && Math.abs(other.y - y) <= VIEW.y,
    );
  }

  snapshot(player: Player): Snapshot {
    const { steps, x, y } = player;
    return { t: 'snapshot', tick: this.ticks, steps, x, y, entities: this.near(player) };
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
      x: instance.map.width / 2 + scatter(),
      y: instance.map.height / 2 + scatter(),
      queue: [],
      allowance: 0,
      steps: 0,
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
