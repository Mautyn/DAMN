import {
  Flight,
  hitRadius,
  Kind,
  type EntityState,
  type Shot,
  type TileMap,
  type Vector,
} from '@damn/shared';

/** A longer pause, such as a hidden tab, is not made up for with a burst of shots. */
const MAX_LATE_SECONDS = 0.05;

/** Decides when to fire while the button is held. */
export function createTrigger() {
  /** Time until the next shot. Below zero in the frame that fires, so that no time is lost. */
  let wait = 0;
  /** `rate` is in shots per second. */
  return (seconds: number, held: boolean, rate: number) => {
    wait -= seconds;
    if (!held || wait > 0) {
      wait = Math.max(0, wait);
      return false;
    }
    wait = Math.max(-MAX_LATE_SECONDS, wait) + 1 / rate;
    return true;
  };
}

export interface FlyingProjectile {
  flight: Flight;
  /** On the ground, in tiles. */
  position: Vector;
}

/** Replays flights from their trajectories. What they hit is up to the server. */
export function createProjectiles(map: TileMap) {
  const flying = new Map<Flight, { seconds: number; distance: number }>();

  return {
    /** `seconds` is how long ago it was fired. Below zero it waits before it appears. */
    add(shot: Shot, seconds = 0) {
      const distance = Math.max(0, seconds) * shot.speed;
      flying.set(new Flight(map, shot), { seconds, distance });
    },

    /**
     * Advances by a frame and returns what to draw. A projectile that does not pierce disappears
     * at the first one it can hit, because the server's answer would come too late, and `onStop`
     * is told who that was.
     */
    update(
      seconds: number,
      targets: EntityState[],
      onStop?: (target: EntityState, shot: Shot) => void,
    ): FlyingProjectile[] {
      const visible: FlyingProjectile[] = [];
      for (const [flight, state] of flying) {
        const from = state.distance;
        state.seconds += seconds;
        if (state.seconds < 0) continue;
        state.distance = Math.min(flight.length, state.seconds * flight.shot.speed);
        const stopper = flight.shot.piercing
          ? undefined
          : targets.find(
              (target) =>
                (target.kind === Kind.player) === flight.shot.hostile &&
                flight.hit(target, from, state.distance, hitRadius(target.kind)) !== null,
            );
        if (stopper) onStop?.(stopper, flight.shot);
        if (stopper || state.distance >= flight.length) flying.delete(flight);
        else visible.push({ flight, position: flight.at(state.distance) });
      }
      return visible;
    },
  };
}
