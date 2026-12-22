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
  /** Which way it flies right now, in radians. */
  heading: number;
  /** How far it has flown, in tiles. */
  distance: number;
}

/** The end of a projectile that hit something instead of flying to the end of its range. */
export interface Impact extends FlyingProjectile {
  /** Who stopped it. Nobody when it was a wall. */
  target?: EntityState;
}

/** Replays flights from their trajectories. What they hit is up to the server. */
export function createProjectiles(map: TileMap) {
  const flying = new Map<Flight, { seconds: number; distance: number }>();

  return {
    /** `seconds` is how long ago it was fired. Below zero it waits before it appears. */
    add(shot: Shot, seconds = 0) {
      const flight = new Flight(map, shot);
      flying.set(flight, { seconds, distance: flight.distanceAfter(Math.max(0, seconds)) });
      return flight;
    },

    /**
     * Advances by a frame and returns what to draw. A projectile that does not pierce disappears
     * at the first one it can hit, because the server's answer would come too late. `onImpact` is
     * told about that and about walls.
     */
    update(
      seconds: number,
      targets: EntityState[],
      onImpact?: (impact: Impact) => void,
    ): FlyingProjectile[] {
      const visible: FlyingProjectile[] = [];
      for (const [flight, state] of flying) {
        const from = state.distance;
        state.seconds += seconds;
        if (state.seconds < 0) continue;
        state.distance = flight.distanceAfter(state.seconds);
        const { shot } = flight;
        let distance = state.distance;
        const target = shot.piercing
          ? undefined
<<<<<<< HEAD
          : targets.find(
              (target) =>
                (target.kind === Kind.player) === flight.shot.hostile &&
                flight.hit(target, from, state.distance, hitRadius(target.kind)) !== null,
            );
        if (stopper) onStop?.(stopper, flight.shot);
        if (stopper || state.distance >= flight.length) flying.delete(flight);
        else visible.push({ flight, position: flight.at(state.distance) });
=======
          : targets.find((candidate) => {
              if ((candidate.kind === Kind.player) !== shot.hostile) return false;
              const hit = flight.hit(candidate, from, state.distance);
              if (hit !== null) distance = hit;
              return hit !== null;
            });
        const projectile = {
          flight,
          distance,
          position: flight.at(distance),
          heading: flight.heading(distance),
        };
        const isOver = state.distance >= flight.length;
        if (target) onImpact?.({ ...projectile, target });
        else if (isOver && flight.hitsWall) onImpact?.(projectile);
        if (target || isOver) flying.delete(flight);
        else visible.push(projectile);
>>>>>>> origin/claude/project-thread-9v8jkz
      }
      return visible;
    },
  };
}
