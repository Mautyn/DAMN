/** The kinds of places a player can be in. Each can have many copies, see `Instance`. */
export const Location = {
  town: 0,
  outlands: 1,
  vault: 2,
  crypt: 3,
  nest: 4,
  bottom: 5,
  /** The house in town with the daily missions. */
  mootHall: 30,
} as const;
export type Location = (typeof Location)[keyof typeof Location];

/** Places where nobody can shoot. */
const SAFE = new Set<Location>([Location.town, Location.vault, Location.mootHall]);

export const isSafe = (location: Location) => SAFE.has(location);
