import {
  DUNGEONS,
  HASTE,
  Location,
  Tile,
  TileMap,
  type Descent,
  type DungeonLocation,
  type MonsterKind,
  type Vector,
} from '@damn/shared';
import type { Arena } from './arena.js';
import type { Spawn } from './monsters.js';
import { createRandom } from './random.js';
import {
  ALTAR_ARENA,
  CAVE_ARENA,
  CRYPT_ARENA,
  EMBER_ARENA,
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
const COLUMNS = 5;
const ROWS = 5;
/** Tiles between a room and the border of its cell, where the corridors turn. */
const MARGIN = 2;
const CELL = { width: MAX_ROOM.width + 2 * MARGIN, height: MAX_ROOM.height + 2 * MARGIN };
interface Range {
  min: number;
  max: number;
}
interface Size {
  /** Rooms on the way from the entrance to the boss, with both of them. */
  way: Range;
  /** Ways that leave the one to the boss, and the rooms on each of them. */
  branches: Range;
  branch: Range;
  /** Branches with an elite at the end. The others end with regular monsters. */
  elites: Range;
}
const USUAL: Size = {
  way: { min: 6, max: 8 },
  branches: { min: 3, max: 5 },
  branch: { min: 1, max: 3 },
  elites: { min: 2, max: 3 },
};
/** Below another dungeon, where nobody should have to walk for long to the next boss. */
const DEEPER: Size = {
  way: { min: 4, max: 5 },
  branches: { min: 2, max: 3 },
  branch: { min: 1, max: 1 },
  elites: { min: 1, max: 2 },
};
/** Corridors that join rooms a second time, so that not every way back is the way there. */
const LOOPS = 2;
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
  /** The room of the secret boss, if the dungeon has one. */
  secretArena?: string[];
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
    secretArena: EMBER_ARENA,
  },
  [Location.bottom]: {
    arena: WELL_ARENA,
    floor: Tile.blacklands,
    scenery: [Tile.obelisk, Tile.ribs],
    secretArena: ALTAR_ARENA,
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

/** How many levels a secret boss is above its dungeon. It is meant for the best items. */
export const SECRET_LEVELS = 6;

/** The room of a secret boss. The tiles of its door are cracked walls until it opens. */
export interface SecretRoom {
  arena: Arena;
  boss: Spawn;
  /** What to put in place of the cracked walls. */
  floor: Tile;
}

export interface DungeonPlan {
  map: TileMap;
  /** Where players enter. */
  start: Vector;
  monsters: Spawn[];
  arena: Arena;
  secret: SecretRoom | null;
}

/**
 * Generates a dungeon. From the entrance there is a way to every walkable tile, except for the ones
 * behind the cracked wall of the secret.
 */
export function generateDungeon(
  location: DungeonLocation,
  seed: number,
  { depth, level, curses }: Descent = { depth: 0, level: DUNGEONS[location].level, curses: [] },
): DungeonPlan {
  const { monsters: regular, elite, boss, secret } = DUNGEONS[location];
  const { way: wayLength, branches, branch, elites } = depth > 0 ? DEEPER : USUAL;
  const isSwarming = curses.includes('swarm');
  /** What all monsters have in common. */
  const common = { level, isInDungeon: true, ...(curses.includes('haste') && { haste: HASTE }) };
  const { arena: bossRoom, floor, wall = Tile.wall, scenery, secretArena } = LOOKS[location];
  const random = createRandom(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)] as T;
  const between = ({ min, max }: Range) => min + Math.floor(random() * (max - min + 1));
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

  /** Joins rooms at random. Returns null when too few branches found a place. */
  function layOut() {
    const first: Cell = [between({ min: 0, max: COLUMNS - 1 }), between({ min: 0, max: ROWS - 1 })];
    const length = between(wayLength);
    // A way this long fits from any cell of the grid. A test tries them all.
    const way = extend([first], length);
    if (!way) throw new Error('No way of this length fits in the grid');

    const rooms = way.map((cell, i) =>
      place(cell, i === 0 ? ENTRANCE : i === way.length - 1 ? bossRoom : pick(ROOMS)),
    );
    const corridors: (readonly [Room, Room])[] = rooms
      .slice(1)
      .map((room, i) => [rooms[i] as Room, room]);
    const lordRoom = rooms.at(-1) as Room;
    /** Every room but those of the bosses, which have one door each. */
    const open = rooms.slice(0, -1);
    const taken = way.slice();
    const freeNextTo = ({ cell }: Room) => neighbours(cell).find((next) => !isTaken(next, taken));
    /** Puts a room next to another one and joins them. Returns null when there is no place. */
    function attach(from: Room, drawing: string[]): Room | null {
      const cell = freeNextTo(from);
      if (!cell) return null;
      const room = place(cell, drawing);
      taken.push(cell);
      corridors.push([from, room]);
      return room;
    }

    // First, because there must be a place for it. Next to the entrance only as a last resort.
    let secretRoom: Room | null = null;
    if (secret) {
      if (!secretArena) throw new Error('A dungeon with a secret needs a room for it');
      for (const from of [...shuffled(open.slice(1)), ...open.slice(0, 1)])
        if ((secretRoom ??= attach(from, secretArena))) break;
      if (!secretRoom) return null;
    }

    const sideRooms: Room[] = [];
    const ends: Room[] = [];
    const wanted = between(branches);
    for (const from of shuffled(open)) {
      if (ends.length === wanted) break;
      let end = from;
      for (let left = between(branch); left > 0; left--) {
        const room = attach(end, pick(ROOMS));
        if (!room) break;
        sideRooms.push(room);
        open.push(room);
        end = room;
      }
      if (end !== from) ends.push(end);
    }
    if (ends.length < branches.min) return null;

    // Two neighbouring rooms are never on the same distance from the entrance, so joining those that
    // are one apart gives another way round and no shortcut.
    const depths = new Map([[rooms[0] as Room, 0]]);
    for (const [from, to] of corridors) depths.set(to, (depths.get(from) ?? 0) + 1);
    const depthOf = (room: Room) => depths.get(room) ?? 0;
    const pairs = open.flatMap((a) =>
      open
        .filter((b) => depthOf(b) === depthOf(a) + 1 && isNextTo(a.cell, b.cell))
        .filter((b) => !corridors.some(([from, to]) => from === a && to === b))
        .map((b) => [a, b] as const),
    );
    corridors.push(...shuffled(pairs).slice(0, LOOPS));
    return { rooms, open, lordRoom, secretRoom, sideRooms, ends, corridors };
  }

  // Most layouts have enough branches, so this takes a few tries at most.
  let layout = layOut();
  while (!layout) layout = layOut();
  const { rooms, open, lordRoom, secretRoom, sideRooms, ends, corridors } = layout;

  const guarded = new Set(isSwarming ? ends : ends.slice(0, between(elites)));
  const touch = secret?.condition.by === 'touch' ? secret.condition : null;
  /** Where the objects of the secret stand. */
  const holders = new Set(
    [...shuffled(sideRooms), ...shuffled(rooms.slice(1, -1))].slice(0, touch?.count ?? 0),
  );

  const map = new TileMap(COLUMNS * CELL.width, ROWS * CELL.height);
  map.fill(wall, 0, 0, map.width, map.height);

  /** Draws a room on the map. Returns what its letters say about who is in it. */
  function build(room: Room, lord: MonsterKind) {
    const found: { places: Vector[]; entrance?: Vector; home?: Spawn } = { places: [] };
    room.drawing.forEach((row, dy) =>
      [...row].forEach((letter, dx) => {
        const x = room.left + dx;
        const y = room.top + dy;
        const drawn: Partial<Record<string, Tile>> = { n: Tile.nest, w: Tile.shaft };
        if (letter !== '#')
          map.fill(letter === 'o' ? pick(scenery) : (drawn[letter] ?? floor), x, y);
        // A body stands in the middle of the tile.
        const at = { x: x + 0.5, y: y + 0.7 };
        if (letter === 'S') found.entrance = at;
        if (letter === 'B') found.home = { ...at, kind: lord, ...common, isBoss: true };
        if (letter === 'm') found.places.push(at);
      }),
    );
    return found;
  }

  const monsters: Spawn[] = [];
  const objects: Vector[] = [];
  let start: Vector = { x: 0, y: 0 };
  for (const room of [...open, lordRoom]) {
    const { places, entrance, home } = build(room, boss);
    if (entrance) start = entrance;
    if (home) monsters.push(home);
    const free = shuffled(places);
    if (touch && holders.has(room)) {
      const at = free.pop();
      if (at) objects.push(at);
    }
    free.forEach((at, i) => {
      const kind = guarded.has(room) && i === 0 ? elite : pick(regular);
      if (i === 0 || isSwarming || random() < CROWD) monsters.push({ ...at, kind, ...common });
    });
  }
  const secretBoss = secret && secretRoom && build(secretRoom, secret.boss).home;
  if (secretBoss) secretBoss.level += SECRET_LEVELS;
  for (const [from, to] of corridors) dig(map, floor, from, to);
  // Only now, because a corridor clears the first tiles of a room.
  if (touch) for (const { x, y } of objects) map.fill(touch.object, Math.floor(x), Math.floor(y));
  const plan = { map, start, monsters, arena: arenaOf(map, lordRoom) };
  if (!secretRoom || !secretBoss) return { ...plan, secret: null };
  const arena = arenaOf(map, secretRoom);
  for (const { x, y } of arena.door) map.fill(Tile.crackedWall, x, y);
  return { ...plan, secret: { arena, boss: secretBoss, floor } };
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

const isNextTo = (a: Cell, b: Cell) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;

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
