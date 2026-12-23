import { Location } from './location.js';
import type { MonsterKind } from './monster.js';
import { Kind } from './protocol.js';
import type { ZoneName } from './zone.js';

export type DungeonLocation = Exclude<
  Location,
  typeof Location.town | typeof Location.outlands | typeof Location.vault | typeof Location.mootHall
>;

export interface Dungeon {
  /** Where in the Outlands its wells open. */
  zone: ZoneName;
  /** The only monster that opens them, when it dies in its own zone. The dungeon is about it. */
  opener: MonsterKind;
  /** How often it does, from 0 to 1. */
  chance: number;
  /** Of all its monsters. */
  level: number;
  /** Regular monsters and an elite that live nowhere else. */
  monsters: MonsterKind[];
  elite: MonsterKind;
  /** Guards the way back. */
  boss: MonsterKind;
}

/** See docs/GDD.md. */
export const DUNGEONS: Record<DungeonLocation, Dungeon> = {
  [Location.crypt]: {
    zone: 'Mire',
    opener: Kind.vodyanoy,
    chance: 0.3,
    level: 15,
    monsters: [Kind['drowned-knight'], Kind.leech, Kind.rusalka],
    elite: Kind.catfish,
    boss: Kind['drowner-king'],
  },
  // Strigas and great bieses are common, so they rarely open a well. All three wells open about as
  // often for the number of monsters killed.
  [Location.nest]: {
    zone: 'Cinderlands',
    opener: Kind.striga,
    chance: 0.04,
    level: 39,
    monsters: [Kind.bat, Kind.strix, Kind.thrall],
    elite: Kind['elder-striga'],
    boss: Kind['striga-mother'],
  },
  [Location.bottom]: {
    zone: 'Blacklands',
    opener: Kind['great-bies'],
    chance: 0.03,
    level: 50,
    monsters: [Kind.imp, Kind.hellhound, Kind['cursed-digger']],
    elite: Kind['chained-bies'],
    boss: Kind['well-bies'],
  },
};

/** Every boss there is. */
export const BOSSES: readonly MonsterKind[] = Object.values(DUNGEONS).map(({ boss }) => boss);

/** How many players fit in one dungeon. */
export const DUNGEON_CAPACITY = 8;

export const isDungeon = (location: Location): location is DungeonLocation => location in DUNGEONS;

/** The dungeon whose well this monster may open when it dies in this zone, or null for most. */
export function dungeonOpenedBy(kind: MonsterKind, zone: ZoneName): DungeonLocation | null {
  const found = Object.entries(DUNGEONS).find(
    ([, dungeon]) => dungeon.opener === kind && dungeon.zone === zone,
  );
  return found ? (Number(found[0]) as DungeonLocation) : null;
}
