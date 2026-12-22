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
  /** One leader and a few minions around it, and how often they live where a regular one would. */
  group: { leader: MonsterKind; minion: MonsterKind; share: number };
}

/** From the starting point outwards, see docs/GDD.md. */
export const ZONES = [
  {
    name: 'Meadows',
    from: 0,
    levels: { min: 1, max: 4 },
    monsters: [Kind.drowner, Kind.ghoul, Kind.raven],
    elite: Kind.scarecrow,
    group: { leader: Kind['great-ghoul'], minion: Kind['lesser-ghoul'], share: 0.35 },
  },
  {
    name: 'Deepwood',
    from: 40,
    levels: { min: 5, max: 8 },
    monsters: [Kind.wolf, Kind.toadstool, Kind.leshy],
    elite: Kind.borovoy,
    group: { leader: Kind['great-wolf'], minion: Kind['lesser-wolf'], share: 0.08 },
  },
  {
    name: 'Mire',
    from: 90,
    levels: { min: 9, max: 13 },
    monsters: [Kind.kikimora, Kind.wisp, Kind.toad],
    elite: Kind.vodyanoy,
    group: { leader: Kind['great-toad'], minion: Kind['lesser-toad'], share: 0.06 },
  },
  {
    name: 'Cinderlands',
    from: 150,
    levels: { min: 14, max: 17 },
    monsters: [Kind.striga, Kind['noon-witch'], Kind['ember-skull']],
    elite: Kind.zmey,
    group: { leader: Kind['great-ember-skull'], minion: Kind['lesser-ember-skull'], share: 0.06 },
  },
  {
    name: 'Blacklands',
    from: 210,
    levels: { min: 18, max: 20 },
    monsters: [Kind.bies, Kind.mora, Kind.likho],
    elite: Kind.koshchei,
    group: { leader: Kind['great-bies'], minion: Kind['lesser-bies'], share: 0.06 },
  },
] as const satisfies Zone[];
export type ZoneName = (typeof ZONES)[number]['name'];

/** No monster lives closer to the starting point, so that nobody is attacked on arrival. */
export const MONSTER_FREE = 18;
/** From here on monsters do not get any stronger. */
const HARDEST = 240;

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
