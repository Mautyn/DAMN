import {
  typicalLevel,
  monsterLevelsAt,
  TICKS_PER_SECOND,
  Tile,
  Kind,
  ZONES,
  type MonsterKind,
  type TileMap,
  type Vector,
  type ZoneName,
} from '@damn/shared';
import { RESPAWN_TICKS, type Spawn } from './monsters.js';
import { createRandom } from './random.js';

/** Small buildings of the Outlands with a miniboss, its guards and a chest. See docs/GDD.md. */

interface Design {
  /** How many of them stand in the zone. */
  count: number;
  miniboss: MonsterKind;
  wall: Tile;
  floor: Tile;
  scenery: Tile;
  /**
   * One letter is one tile:
   *
   * - `#` wall
   * - `.` floor, also in the doors
   * - `o` something that stands in the way
   * - `m` a guard
   * - `B` the miniboss
   * - `C` the chest, with floor below it for the loot
   * - a space is the bare ground outside
   */
  drawing: string[];
}

const parse = (drawing: string) => drawing.split('\n').slice(1, -1);

export const LAIRS: Record<ZoneName, Design> = {
  // A chapel with a door at the end of the nave.
  Meadows: {
    count: 2,
    miniboss: Kind.upir,
    wall: Tile.wall,
    floor: Tile.cobble,
    scenery: Tile.pillar,
    drawing: parse(`
    ###########    
    #....C....#    
    #.........#    
#####.........#####
#.................#
#..o...........o..#
#.................#
#..m.....B.....m..#
#.................#
#..o...........o..#
#.................#
#..m...........m..#
#.................#
########...########
`),
  },
  // A hunting lodge.
  Deepwood: {
    count: 3,
    miniboss: Kind.werewolf,
    wall: Tile.logWall,
    floor: Tile.planks,
    scenery: Tile.barrel,
    drawing: parse(`
#####################
#.........C.........#
#.m...............m.#
#...................#
#...oo.........oo...#
#...................#
#.........B.........#
#...................#
#...oo.........oo...#
#...................#
#.m...............m.#
#...................#
#########...#########
`),
  },
  // A round hut on the swamp.
  Mire: {
    count: 3,
    miniboss: Kind['bog-hag'],
    wall: Tile.logWall,
    floor: Tile.planks,
    scenery: Tile.barrel,
    drawing: parse(`
    ###########    
  ###....C....###  
###.............###
#.................#
#..m...........m..#
#.................#
#.....o.....o.....#
#........B........#
#.....o.....o.....#
#.................#
#..m...........m..#
#.................#
###.............###
  ###.........###  
    ####...####    
`),
  },
  // A burnt smithy with two doors.
  Cinderlands: {
    count: 4,
    miniboss: Kind['ash-smith'],
    wall: Tile.brickWall,
    floor: Tile.cobble,
    scenery: Tile.anvil,
    drawing: parse(`
#####################
#.....#...C...#.....#
#..m..#.......#..m..#
#.....#.......#.....#
#...................#
#...................#
#....o.........o....#
#.........B.........#
#....o.........o....#
#...................#
#..m.............m..#
#...................#
#####...#####...#####
`),
  },
  // A shrine open to three sides.
  Blacklands: {
    count: 5,
    miniboss: Kind['bone-priest'],
    wall: Tile.wall,
    floor: Tile.crypt,
    scenery: Tile.pillar,
    drawing: parse(`
      #########      
    ###.......###    
  ###.....C.....###  
  #...............#  
###..m.........m..###
#...................#
#.....o.......o.....#
.....................
..........B..........
.....................
#.....o.......o.....#
#...................#
###..m.........m..###
  #...............#  
  ###...........###  
    ###.......###    
      ###...###      
`),
  },
};

/** Bare tiles around a building. */
const YARD = 2;
/** Tiles between the middle of a building and the borders of its zone, so that it fits inside. */
const BORDER = 14;
/**
 * The first ones leave room for weak monsters around the starting point. New players would die to
 * the guards otherwise.
 */
const NEAREST = 37;
/** The farthest the middle of a building can be from the starting point. */
const FARTHEST = 236;
/** How far a building may be from its even place around the starting point, as a part of a gap. */
const SCATTER = 0.25;

/** A building on the map. Every copy of the Outlands has the same ones. */
export interface Lair {
  zone: ZoneName;
  /** The top left tile, and the size with the walls. */
  left: number;
  top: number;
  width: number;
  height: number;
  /** The tile with the chest. */
  chest: Vector;
  /** The miniboss and its guards. */
  spawns: Spawn[];
}

/** Whether a point is inside the building or up to `margin` tiles from it. */
export const isIn = ({ left, top, width, height }: Lair, { x, y }: Vector, margin = 0) =>
  x >= left - margin && y >= top - margin && x < left + width + margin && y < top + height + margin;

/** Chooses where the buildings stand: all around the starting point in each zone. */
export function planLairs(centre: number, seed: number): Lair[] {
  const random = createRandom(seed);
  return ZONES.flatMap(({ name, from, monsters }, i) => {
    const { count, miniboss, drawing } = LAIRS[name];
    const width = drawing[0]?.length ?? 0;
    const height = drawing.length;
    // Those of the first zone reach into the second, whose own ones stand behind them.
    const nearest = Math.max(NEAREST + i * 2 * BORDER, from + BORDER);
    const farthest = Math.max(
      nearest,
      Math.min(FARTHEST, (ZONES[i + 1]?.from ?? Infinity) - BORDER),
    );
    const start = random();
    return Array.from({ length: count }, (_, n): Lair => {
      const turn = (start + n + (random() * 2 - 1) * SCATTER) / count;
      const distance = nearest + random() * (farthest - nearest);
      const left = Math.round(centre + Math.cos(turn * 2 * Math.PI) * distance - width / 2);
      const top = Math.round(centre + Math.sin(turn * 2 * Math.PI) * distance - height / 2);
      const level = typicalLevel(monsterLevelsAt(distance));
      let chest: Vector = { x: left, y: top };
      const spawns: Spawn[] = [];
      drawing.forEach((row, dy) =>
        [...row].forEach((letter, dx) => {
          // A body stands in the middle of the tile.
          const at = { x: left + dx + 0.5, y: top + dy + 0.7 };
          if (letter === 'C') chest = { x: left + dx, y: top + dy };
          if (letter === 'B') spawns.push({ ...at, kind: miniboss, level });
          if (letter === 'm') {
            const kind = monsters[Math.floor(random() * monsters.length)] as MonsterKind;
            spawns.push({ ...at, kind, level });
          }
        }),
      );
      const lair: Lair = { zone: name, left, top, width, height, chest, spawns };
      for (const spawn of spawns) spawn.lair = lair;
      return lair;
    });
  });
}

/** Builds it on the map, on bare ground. `groundAt` says what the ground of a tile is. */
export function build(map: TileMap, lair: Lair, groundAt: (x: number, y: number) => Tile) {
  const { left, top, width, height } = lair;
  const { wall, floor, scenery, drawing } = LAIRS[lair.zone];
  for (let y = top - YARD; y < top + height + YARD; y++)
    for (let x = left - YARD; x < left + width + YARD; x++) {
      const letter = drawing[y - top]?.[x - left] ?? ' ';
      const tile =
        letter === ' '
          ? groundAt(x, y)
          : letter === '#'
            ? wall
            : letter === 'o'
              ? scenery
              : letter === 'C'
                ? Tile.lairChest
                : floor;
      map.fill(tile, x, y);
    }
}

/** Nobody appears on top of a player inside, but whoever stays longer than this is on their own. */
export const PATIENCE_TICKS = 5 * 60 * TICKS_PER_SECOND;

/** Lairs whose miniboss is dead. */
export type Cleared = ReadonlySet<Lair>;
export const NO_CHESTS: readonly Vector[] = [];

export const isMiniboss = ({ kind, lair }: Spawn) =>
  lair !== undefined && LAIRS[lair.zone].miniboss === kind;

/** Who is dead in the lairs of one copy of the Outlands, and which chests are open. */
export class Lairs {
  /** Nobody ever returns to these. */
  readonly cleared: Set<Lair>;
  /** The guards killed while their miniboss lives, with the ticks at which they come back. */
  private readonly fallen = new Map<Lair, { home: Spawn; tick: number }[]>();
  /** The tiles of the open chests. Replaced on every change, never modified. */
  openChests = NO_CHESTS;

  /** `cleared` are those of an earlier copy which has closed. */
  constructor(cleared: Cleared = new Set()) {
    this.cleared = new Set(cleared);
    this.listChests();
  }

  /** Call it when someone who lives in a lair dies. */
  bury(home: Spawn, tick: number) {
    const { lair } = home;
    if (!lair || this.cleared.has(lair)) return;
    if (isMiniboss(home)) {
      this.cleared.add(lair);
      this.fallen.delete(lair);
      this.listChests();
      return;
    }
    const fallen = this.fallen.get(lair) ?? [];
    this.fallen.set(lair, [...fallen, { home, tick: tick + RESPAWN_TICKS }]);
  }

  /** Which guards come back in this tick. */
  returning(tick: number, players: Iterable<Vector>): Spawn[] {
    const back: Spawn[] = [];
    for (const [lair, fallen] of this.fallen) {
      const due = fallen.filter((one) => one.tick <= tick);
      if (due.length === 0) continue;
      const deadline = Math.min(...due.map((one) => one.tick)) + PATIENCE_TICKS;
      if (tick < deadline && [...players].some((player) => isIn(lair, player))) continue;
      back.push(...due.map(({ home }) => home));
      const left = fallen.filter((one) => !due.includes(one));
      if (left.length > 0) this.fallen.set(lair, left);
      else this.fallen.delete(lair);
    }
    return back;
  }

  private listChests() {
    this.openChests = [...this.cleared].map(({ chest }) => chest);
  }
}
