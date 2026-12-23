import { DUNGEONS, Location, Tile, TileMap, type DungeonLocation, type Vector } from '@damn/shared';
import type { Arena } from './arena.js';
import type { Spawn } from './monsters.js';
import { createRandom } from './random.js';
import {
  CAVE_ARENA,
  CRYPT_ARENA,
  ENTRANCE,
  FIELD_ARENA,
  MAX_ROOM,
  NEST_ARENA,
  OPEN_ARENA,
  ROOMS,
  SPRING_ARENA,
  WELL_ARENA,
} from './rooms.js';

/** A dungeon is a grid of cells with at most one room in each. */
const COLUMNS = 4;
const ROWS = 4;
/** Tiles between a room and the border of its cell, where the corridors turn. */
const MARGIN = 2;
const CELL = { width: MAX_ROOM.width + 2 * MARGIN, height: MAX_ROOM.height + 2 * MARGIN };
/** Rooms on the way from the entrance to the boss, with both of them. */
const WAY = { min: 6, max: 8 };
/** Rooms off the way, each with an elite monster. */
const SIDE_ROOMS = { min: 1, max: 2 };
/** Tiles from the middle of a corridor or a door to its edge, so they are 3 tiles wide. */
const HALF_CORRIDOR = 1;
/** The part of the places for monsters in a room that are taken. */
const CROWD = 0.8;

interface Look {
  /** The room of the boss. */
  arena: string[];
  floor: Tile;
  /** Plain stone when left out. */
  wall?: Tile;
  /** What stands in the rooms. Repeated tiles are more common. */
  scenery: Tile[];
}
const LOOKS: Record<DungeonLocation, Look> = {
  [Location.crypt]: {
    arena: CRYPT_ARENA,
    floor: Tile.crypt,
    scenery: [Tile.pillar, Tile.pillar, Tile.tomb],
  },
  [Location.nest]: {
    arena: NEST_ARENA,
    floor: Tile.cinderlands,
    scenery: [Tile.nest, Tile.nest, Tile.cinders, Tile.burntTree],
  },
  [Location.bottom]: {
    arena: WELL_ARENA,
    floor: Tile.blacklands,
    scenery: [Tile.obelisk, Tile.ribs],
  },
  [Location.barn]: {
    arena: FIELD_ARENA,
    floor: Tile.planks,
    wall: Tile.logWall,
    scenery: [Tile.hay, Tile.hay, Tile.barrel, Tile.crate],
  },
  [Location.warren]: {
    arena: CAVE_ARENA,
    floor: Tile.earth,
    wall: Tile.earthWall,
    scenery: [Tile.bones, Tile.bones, Tile.grave],
  },
  [Location.hollow]: {
    arena: SPRING_ARENA,
    floor: Tile.deepwood,
    wall: Tile.rootWall,
    scenery: [Tile.giantMushroom, Tile.giantMushroom, Tile.stump],
  },
  [Location.rootwood]: {
    arena: CAVE_ARENA,
    floor: Tile.deepwood,
    wall: Tile.rootWall,
    scenery: [Tile.roots, Tile.roots, Tile.stump],
  },
  [Location.loom]: {
    arena: OPEN_ARENA,
    floor: Tile.planks,
    wall: Tile.logWall,
    scenery: [Tile.cobweb, Tile.cobweb, Tile.barrel],
  },
  [Location.fen]: {
    arena: CAVE_ARENA,
    floor: Tile.mire,
    wall: Tile.wall,
    scenery: [Tile.sunkenSkull, Tile.willow, Tile.pillar],
  },
  [Location.field]: {
    arena: OPEN_ARENA,
    floor: Tile.stubble,
    wall: Tile.brickWall,
    scenery: [Tile.sheaf, Tile.sheaf, Tile.sheaf],
  },
  [Location.hoard]: {
    arena: OPEN_ARENA,
    floor: Tile.cinderlands,
    wall: Tile.brickWall,
    scenery: [Tile.dragonGold, Tile.dragonGold, Tile.bones, Tile.brazier],
  },
  [Location.nightmares]: {
    arena: SPRING_ARENA,
    floor: Tile.dreamBoards,
    wall: Tile.palaceWall,
    scenery: [Tile.bed, Tile.candles, Tile.candles],
  },
  [Location.treasury]: {
    arena: SPRING_ARENA,
    floor: Tile.palaceFloor,
    wall: Tile.palaceWall,
    scenery: [Tile.goldenKnight, Tile.goldenKnight, Tile.brazier],
  },
};

/** The column and the row. */
type Cell = readonly [number, number];

interface Room {
  cell: Cell;
  drawing: string[];
  /** The top left tile. */
  left: number;
  top: number;
}

export interface DungeonPlan {
  map: TileMap;
  /** Where players enter. */
  start: Vector;
  monsters: Spawn[];
  arena: Arena;
}

/** Generates a dungeon. From the entrance there is a way to every walkable tile. */
export function generateDungeon(location: DungeonLocation, seed: number): DungeonPlan {
  const { level, monsters: regular, elite, boss } = DUNGEONS[location];
  const { arena: bossRoom, floor, wall = Tile.wall, scenery } = LOOKS[location];
  const random = createRandom(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)] as T;
  const between = ({ min, max }: { min: number; max: number }) =>
    min + Math.floor(random() * (max - min + 1));
  const shuffled = <T>(list: T[]) =>
    list
      .map((item) => ({ item, order: random() }))
      .sort((a, b) => a.order - b.order)
      .map(({ item }) => item);

  const neighbours = ([column, row]: Cell) =>
    shuffled<Cell>([
      [column + 1, row],
      [column - 1, row],
      [column, row + 1],
      [column, row - 1],
    ]).filter(([x, y]) => x >= 0 && y >= 0 && x < COLUMNS && y < ROWS);

  /** Extends a way that never crosses itself to this many cells, or returns null. */
  function extend(way: Cell[], length: number): Cell[] | null {
    if (way.length === length) return way;
    for (const next of neighbours(way.at(-1) as Cell)) {
      if (isTaken(next, way)) continue;
      const longer = extend([...way, next], length);
      if (longer) return longer;
    }
    return null;
  }

  /** Puts a room, perhaps mirrored, somewhere in its cell. */
  function place(cell: Cell, drawing: string[]): Room {
    const rows = random() < 0.5 ? drawing : drawing.toReversed();
    const mirrored = random() < 0.5 ? rows : rows.map((row) => [...row].reverse().join(''));
    const { width, height } = sizeOf(drawing);
    return {
      cell,
      drawing: mirrored,
      left: cell[0] * CELL.width + MARGIN + between({ min: 0, max: MAX_ROOM.width - width }),
      top: cell[1] * CELL.height + MARGIN + between({ min: 0, max: MAX_ROOM.height - height }),
    };
  }

  const first: Cell = [between({ min: 0, max: COLUMNS - 1 }), between({ min: 0, max: ROWS - 1 })];
  const length = between(WAY);
  // A way this long fits from any cell of the grid. A test tries them all.
  const way = extend([first], length);
  if (!way) throw new Error('No way of this length fits in the grid');

  const rooms = way.map((cell, i) =>
    place(cell, i === 0 ? ENTRANCE : i === way.length - 1 ? bossRoom : pick(ROOMS)),
  );
  const corridors = rooms.slice(1).map((room, i) => [rooms[i] as Room, room] as const);
  const sideRooms: Room[] = [];
  // The only door to the boss is the one at the end of the way.
  const candidates = shuffled(rooms.slice(1, -1));
  const wanted = between(SIDE_ROOMS);
  for (const from of candidates) {
    if (sideRooms.length === wanted) break;
    const cell = neighbours(from.cell).find(
      (next) =>
        !isTaken(
          next,
          [...rooms, ...sideRooms].map((room) => room.cell),
        ),
    );
    if (!cell) continue;
    const room = place(cell, pick(ROOMS));
    sideRooms.push(room);
    corridors.push([from, room]);
  }

  const map = new TileMap(COLUMNS * CELL.width, ROWS * CELL.height);
  map.fill(wall, 0, 0, map.width, map.height);
  const monsters: Spawn[] = [];
  let start: Vector = { x: 0, y: 0 };
  for (const room of [...rooms, ...sideRooms]) {
    const places: Vector[] = [];
    room.drawing.forEach((row, dy) =>
      [...row].forEach((letter, dx) => {
        const x = room.left + dx;
        const y = room.top + dy;
        const drawn: Partial<Record<string, Tile>> = { n: Tile.nest, w: Tile.shaft };
        if (letter !== '#')
          map.fill(letter === 'o' ? pick(scenery) : (drawn[letter] ?? floor), x, y);
        // A body stands in the middle of the tile.
        const at = { x: x + 0.5, y: y + 0.7 };
        if (letter === 'S') start = at;
        if (letter === 'B') monsters.push({ ...at, kind: boss, level, isBoss: true });
        if (letter === 'm') places.push(at);
      }),
    );
    const isSide = sideRooms.includes(room);
    shuffled(places).forEach((at, i) => {
      const kind = isSide && i === 0 ? elite : pick(regular);
      if (i === 0 || random() < CROWD) monsters.push({ ...at, kind, level });
    });
  }
  for (const [from, to] of corridors) dig(map, floor, from, to);
  return { map, start, monsters, arena: arenaOf(map, rooms.at(-1) as Room) };
}

/** The room of the boss with its door, which is wherever a corridor broke through its walls. */
function arenaOf(map: TileMap, { drawing, left, top }: Room): Arena {
  const { width, height } = sizeOf(drawing);
  const door: Vector[] = [];
  for (let y = top; y < top + height; y++)
    for (let x = left; x < left + width; x++) {
      const isWall = x === left || y === top || x === left + width - 1 || y === top + height - 1;
      if (isWall && !map.isSolid(x, y)) door.push({ x, y });
    }
  return { left, top, width, height, door };
}

const isTaken = ([column, row]: Cell, cells: Cell[]) =>
  cells.some(([x, y]) => x === column && y === row);

const sizeOf = (drawing: string[]) => ({
  width: drawing[0]?.length ?? 0,
  height: drawing.length,
});

/** The middle tile of a room. The doors are straight to its sides. */
const middleTile = ({ drawing, left, top }: Room) => {
  const { width, height } = sizeOf(drawing);
  return { x: left + (width - 1) / 2, y: top + (height - 1) / 2 };
};

/**
 * Joins two rooms in neighbouring cells. The corridor leaves each through the middle of its side
 * and turns at the border between the cells, where there are no rooms.
 */
function dig(map: TileMap, floor: Tile, a: Room, b: Room) {
  // From left to right or from the top down.
  const isReversed = a.cell[0] + a.cell[1] > b.cell[0] + b.cell[1];
  const [first, second] = isReversed ? [b, a] : [a, b];
  const from = middleTile(first);
  const to = middleTile(second);
  /** Digs straight between two tiles, whichever comes first. */
  const digLine = (x: number, y: number, endX: number, endY: number) =>
    map.fill(
      floor,
      Math.min(x, endX) - HALF_CORRIDOR,
      Math.min(y, endY) - HALF_CORRIDOR,
      Math.abs(endX - x) + 2 * HALF_CORRIDOR + 1,
      Math.abs(endY - y) + 2 * HALF_CORRIDOR + 1,
    );
  if (first.cell[1] === second.cell[1]) {
    const border = second.cell[0] * CELL.width;
    digLine(first.left + sizeOf(first.drawing).width - 1, from.y, border, from.y);
    digLine(border, from.y, border, to.y);
    digLine(border, to.y, second.left, to.y);
  } else {
    const border = second.cell[1] * CELL.height;
    digLine(from.x, first.top + sizeOf(first.drawing).height - 1, from.x, border);
    digLine(from.x, border, to.x, border);
    digLine(to.x, border, to.x, second.top);
  }
}
