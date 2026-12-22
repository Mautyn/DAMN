/** A ring of the Outlands around the starting point. */
export interface Zone {
  name: string;
  /** Tiles from the starting point to where it begins. It ends where the next one begins. */
  from: number;
}

/** From the starting point outwards, see docs/GDD.md. */
export const ZONES = [
  { name: 'Meadows', from: 0 },
  { name: 'Deepwood', from: 40 },
  { name: 'Mire', from: 90 },
  { name: 'Cinderlands', from: 150 },
  { name: 'Blacklands', from: 210 },
] as const satisfies Zone[];
export type ZoneName = (typeof ZONES)[number]['name'];

/** The zone this many tiles from the starting point. */
export const zoneAt = (distance: number) =>
  ZONES.findLast(({ from }) => distance >= from) ?? ZONES[0];
