import type { MonsterKind } from './monster.js';
import { Kind } from './protocol.js';

/** A ring of the Outlands around the starting point. */
export interface Zone {
  name: string;
  /** Tiles from the starting point to where it begins. It ends where the next one begins. */
  from: number;
  /** The levels of its monsters, from its inner to its outer border. */
  levels: { min: number; max: number };
  monsters: MonsterKind[];
  elite: MonsterKind;
}

/** From the starting point outwards, see docs/GDD.md. */
export const ZONES = [
  {
    name: 'Meadows',
    from: 0,
    levels: { min: 1, max: 5 },
    monsters: [Kind.drowner, Kind.ghoul, Kind.raven],
    elite: Kind.scarecrow,
  },
  {
    name: 'Deepwood',
    from: 40,
    levels: { min: 6, max: 15 },
    monsters: [Kind.wolf, Kind.toadstool, Kind.leshy],
    elite: Kind.borovoy,
  },
  {
    name: 'Mire',
    from: 90,
    levels: { min: 16, max: 27 },
    monsters: [Kind.kikimora, Kind.wisp, Kind.toad],
    elite: Kind.vodyanoy,
  },
  {
    name: 'Cinderlands',
    from: 150,
    levels: { min: 28, max: 39 },
    monsters: [Kind.striga, Kind['noon-witch'], Kind['ember-skull']],
    elite: Kind.zmey,
  },
  {
    name: 'Blacklands',
    from: 210,
    levels: { min: 40, max: 50 },
    monsters: [Kind.bies, Kind.mora, Kind.likho],
    elite: Kind.koshchei,
  },
] as const satisfies Zone[];
export type ZoneName = (typeof ZONES)[number]['name'];

/** No monster lives closer to the starting point, so that nobody is attacked on arrival. */
export const MONSTER_FREE = 18;
/** From here on monsters do not get any stronger. Only the corners of the map are this far. */
const HARDEST = 265;

/** The zone this many tiles from the starting point. */
export const zoneAt = (distance: number) =>
  ZONES.findLast(({ from }) => distance >= from) ?? ZONES[0];

/** The level of the monsters that live this many tiles from the starting point. */
export function monsterLevelAt(distance: number) {
  const zone = zoneAt(distance);
  const { min, max } = zone.levels;
  const start = Math.max(MONSTER_FREE, zone.from);
  const end = ZONES.find(({ from }) => from > distance)?.from ?? HARDEST;
  const share = Math.max(0, (distance - start) / (end - start));
  return Math.min(max, min + Math.floor(share * (max - min + 1)));
}
