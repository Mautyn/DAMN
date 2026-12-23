import { Location } from './location.js';
import type { MonsterKind } from './monster.js';
import { Kind } from './protocol.js';
import { ZONES, type ZoneName } from './zone.js';

export type DungeonLocation = Exclude<
  Location,
  typeof Location.town | typeof Location.outlands | typeof Location.vault
>;

export interface Dungeon {
  /** Where in the Outlands its wells open. Its monsters come from there too. */
  zone: ZoneName;
  /** Of all its monsters. */
  level: number;
  /** Guards the way back. */
  boss: MonsterKind;
}

/** See docs/GDD.md. */
export const DUNGEONS: Record<DungeonLocation, Dungeon> = {
  [Location.crypt]: { zone: 'Deepwood', level: 15, boss: Kind['drowner-king'] },
  [Location.nest]: { zone: 'Cinderlands', level: 39, boss: Kind['striga-mother'] },
  [Location.bottom]: { zone: 'Blacklands', level: 50, boss: Kind['well-bies'] },
};

/** Every boss there is. */
export const BOSSES: readonly MonsterKind[] = Object.values(DUNGEONS).map(({ boss }) => boss);

/** How many players fit in one dungeon. */
export const DUNGEON_CAPACITY = 8;

export const isDungeon = (location: Location): location is DungeonLocation => location in DUNGEONS;

/** The dungeon whose well this monster may open when it dies, or null for most of them. */
export function dungeonOpenedBy(kind: MonsterKind): DungeonLocation | null {
  const zone = ZONES.find(({ elite }) => elite === kind);
  const found = Object.entries(DUNGEONS).find(([, dungeon]) => dungeon.zone === zone?.name);
  return found ? (Number(found[0]) as DungeonLocation) : null;
}
