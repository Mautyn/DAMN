import { Location } from './location.js';
import type { MonsterKind } from './monster.js';
import { Kind } from './protocol.js';
import type { ZoneName } from './zone.js';

export type DungeonLocation = Exclude<
  Location,
  typeof Location.town | typeof Location.outlands | typeof Location.vault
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
  [Location.barn]: {
    zone: 'Meadows',
    opener: Kind.scarecrow,
    chance: 0.3,
    level: 5,
    monsters: [Kind['straw-doll'], Kind['barn-rat'], Kind['rotten-pumpkin']],
    elite: Kind.thresher,
    boss: Kind['straw-king'],
  },
  [Location.warren]: {
    zone: 'Meadows',
    opener: Kind.ghoul,
    chance: 0.04,
    level: 4,
    monsters: [Kind['grave-worm'], Kind.gnawer, Kind['bone-hound']],
    elite: Kind['corpse-eater'],
    boss: Kind['grave-glutton'],
  },
  [Location.hollow]: {
    zone: 'Deepwood',
    opener: Kind.toadstool,
    chance: 0.04,
    level: 9,
    monsters: [Kind.sporeling, Kind.puffball, Kind['rot-beetle']],
    elite: Kind['mould-knight'],
    boss: Kind['amanita-queen'],
  },
  [Location.rootwood]: {
    zone: 'Deepwood',
    opener: Kind.leshy,
    chance: 0.04,
    level: 13,
    monsters: [Kind['root-crawler'], Kind['acorn-sprite'], Kind['bark-wolf']],
    elite: Kind['thorn-stag'],
    boss: Kind['elder-oak'],
  },
  [Location.loom]: {
    zone: 'Mire',
    opener: Kind.kikimora,
    chance: 0.04,
    level: 20,
    monsters: [Kind['spindle-spider'], Kind.cocoon, Kind.spinner],
    elite: Kind['web-widow'],
    boss: Kind['great-weaver'],
  },
  [Location.fen]: {
    zone: 'Mire',
    opener: Kind.wisp,
    chance: 0.04,
    level: 24,
    monsters: [Kind['lost-soul'], Kind['bog-pilgrim'], Kind['fen-moth']],
    elite: Kind.ferryman,
    boss: Kind['lantern-keeper'],
  },
  [Location.field]: {
    zone: 'Cinderlands',
    opener: Kind['noon-witch'],
    chance: 0.04,
    level: 30,
    monsters: [Kind['wheat-wraith'], Kind.locust, Kind['burnt-reaper']],
    elite: Kind['dusk-witch'],
    boss: Kind['lady-midday'],
  },
  [Location.hoard]: {
    zone: 'Cinderlands',
    opener: Kind.zmey,
    chance: 0.3,
    level: 35,
    monsters: [Kind.whelp, Kind.salamander, Kind['charred-knight']],
    elite: Kind.wyvern,
    boss: Kind['zmey-gorynych'],
  },
  [Location.nightmares]: {
    zone: 'Blacklands',
    opener: Kind['great-mora'],
    chance: 0.03,
    level: 44,
    monsters: [Kind.sleepwalker, Kind['night-hand'], Kind['dream-eater']],
    elite: Kind['night-mare'],
    boss: Kind['dream-mother'],
  },
  [Location.treasury]: {
    zone: 'Blacklands',
    opener: Kind.koshchei,
    chance: 0.3,
    level: 48,
    monsters: [Kind['deathless-guard'], Kind['grave-hare'], Kind['iron-duck']],
    elite: Kind.mimic,
    boss: Kind['deathless-king'],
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
