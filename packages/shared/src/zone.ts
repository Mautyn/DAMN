import type { MonsterKind } from './monster.js';
import { Kind } from './protocol.js';

/** Monsters of all these levels live side by side. */
export interface Levels {
  min: number;
  max: number;
}

/** One leader and a few minions around it. */
export interface Group {
  leader: MonsterKind;
  minion: MonsterKind;
  /** How often they live where a regular monster would. */
  share: number;
}

/** A ring of the Outlands around the starting point. */
export interface Zone {
  name: string;
  /** Tiles from the starting point to where it begins. It ends where the next one begins. */
  from: number;
  /** The levels of the monsters at its inner border. They change evenly up to the next zone. */
  levels: Levels;
  monsters: MonsterKind[];
  elite: MonsterKind;
  group: Group | null;
  /**
   * The strong ones that walk alone in the open. Where there are any, nobody else but the elite
   * lives there: no group and no visitor, and the regular monsters stay in lairs and dungeons.
   */
  mighty: MonsterKind[];
}

/** From the starting point outwards, see docs/GDD.md. */
export const ZONES = [
  {
    name: 'Meadows',
    from: 0,
    levels: { min: 1, max: 1 },
    monsters: [Kind.drowner, Kind.ghoul, Kind.raven],
    elite: Kind.scarecrow,
    group: { leader: Kind['great-ghoul'], minion: Kind['lesser-ghoul'], share: 0.12 },
    mighty: [],
  },
  {
    name: 'Deepwood',
    from: 80,
    levels: { min: 2, max: 6 },
    monsters: [Kind.wolf, Kind.toadstool, Kind.leshy],
    elite: Kind.borovoy,
    group: { leader: Kind['great-wolf'], minion: Kind['lesser-wolf'], share: 0.08 },
    mighty: [],
  },
  {
    name: 'Mire',
    from: 180,
    levels: { min: 9, max: 15 },
    monsters: [Kind.kikimora, Kind.wisp, Kind.toad],
    elite: Kind.vodyanoy,
    group: { leader: Kind['great-toad'], minion: Kind['lesser-toad'], share: 0.06 },
    mighty: [],
  },
  {
    name: 'Cinderlands',
    from: 300,
    levels: { min: 18, max: 26 },
    monsters: [Kind.striga, Kind['noon-witch'], Kind['ember-skull']],
    elite: Kind.zmey,
    group: { leader: Kind['great-ember-skull'], minion: Kind['lesser-ember-skull'], share: 0.06 },
    mighty: [],
  },
  {
    name: 'Blacklands',
    from: 420,
    levels: { min: 27, max: 39 },
    monsters: [Kind.bies, Kind.mora, Kind.likho],
    elite: Kind.koshchei,
    group: null,
    mighty: [Kind['great-bies'], Kind['great-mora'], Kind['great-likho']],
  },
] as const satisfies Zone[];
export type ZoneName = (typeof ZONES)[number]['name'];

/** No monster lives closer to the starting point, so that nobody is attacked on arrival. */
export const MONSTER_FREE = 18;
/** From here on monsters do not get any stronger. Only the corners of the map are this far. */
const HARDEST = { from: 600, levels: { min: 40, max: 50 } };

/** The zone this many tiles from the starting point. */
export const zoneAt = (distance: number) =>
  ZONES.findLast(({ from }) => distance >= from) ?? ZONES[0];

/** The levels of the monsters that live this many tiles from the starting point. */
export function monsterLevelsAt(distance: number): Levels {
  const zone = zoneAt(distance);
  const next = ZONES.find(({ from }) => from > distance) ?? HARDEST;
  const start = Math.max(MONSTER_FREE, zone.from);
  const share = Math.min(1, Math.max(0, (distance - start) / (next.from - start)));
  const between = (inner: number, outer: number) => Math.round(inner + share * (outer - inner));
  return {
    min: between(zone.levels.min, next.levels.min),
    max: between(zone.levels.max, next.levels.max),
  };
}

/** All levels that live in a zone, from the lowest at its inner border to the highest. */
export function levelsIn({ from, levels }: Zone): Levels {
  const next = ZONES.find((zone) => zone.from > from) ?? HARDEST;
  return { min: levels.min, max: next.levels.max };
}

export const typicalLevel = ({ min, max }: Levels) => Math.floor((min + max) / 2);

/** The regular monsters of the zones next to this one, which visit it. None dare to join the mighty. */
export function neighboursOf({ from, mighty }: Zone): MonsterKind[] {
  if (mighty.length > 0) return [];
  const i = ZONES.findIndex((zone) => zone.from === from);
  return [ZONES[i - 1], ZONES[i + 1]].flatMap((zone) => zone?.monsters ?? []);
}
