/** The kinds of places a player can be in. Each can have many copies, see `Instance`. */
export const Location = { town: 0, outlands: 1, crypt: 2, nest: 3, bottom: 4 } as const;
export type Location = (typeof Location)[keyof typeof Location];

/** Places where nobody can shoot. */
const SAFE = new Set<Location>([Location.town]);

export const isSafe = (location: Location) => SAFE.has(location);
