import type { Location } from '@damn/shared';

/** What the two processes of a load test tell each other. */

export interface Options {
  /** How many accounts to prepare. */
  players: number;
  /**
   * Whether everyone in the Outlands fights in one place instead of all over the map. There nobody
   * dies, neither players nor monsters, so the fight never gets any smaller.
   */
  together: boolean;
  /** Any free one when missing. */
  port?: number;
}

/** The first message of the server. */
export interface Ready {
  port: number;
  players: { character: number; cookie: string }[];
}

export type Command = 'measure' | 'report' | 'stop';

/** Everything since the last `measure`, times in milliseconds. */
export interface Report {
  /** How long each tick took. */
  durations: number[];
  /** From the end of one tick to the end of the next. */
  intervals: number[];
  /** How many projectiles were in the air in the place with the most of them, at each tick. */
  projectiles: number[];
  /** The longest time for which nothing else could run. */
  blocked: number;
  /** At the end. */
  places: { location: Location; players: number; monsters: number }[];
  /** Memory in bytes. */
  rss: number;
  /** Microseconds since the start of the process. */
  cpu: { user: number; system: number };
}
