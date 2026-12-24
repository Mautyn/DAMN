import { Location, Tile, TileMap, type TileChange, type Vector } from '@damn/shared';
import type { WorldMessage } from './connection.js';
import type { Exploration } from './exploration.js';

/** Half of a marker without its middle pixel and its outline. */
const MARKER = 1;

/** The crown of the nemesis. */
const CROWN = ['#...#', '##.##', '#####', '#####'];

/** Everything from the palette. */
const COLOURS = {
  self: '#e0dac8',
  party: '#e0ae3e',
  other: '#78b6ba',
  chosen: '#e0dac8',
  outline: '#08070c',
  obstacle: '#191621',
  well: '#78b6ba',
  overflow: '#9863b3',
  chest: '#e0ae3e',
  wall: '#77758a',
  egg: '#b8452e',
  nemesis: '#e0ae3e',
};
const GROUND: Partial<Record<Tile, string>> = {
  [Tile.grass]: '#324a35',
  [Tile.flowers]: '#324a35',
  [Tile.cobble]: '#4b4859',
  [Tile.cat]: '#4b4859',
  [Tile.deepwood]: '#20342a',
  [Tile.mushrooms]: '#20342a',
  [Tile.mire]: '#4a2b26',
  [Tile.reeds]: '#4a2b26',
  [Tile.bog]: '#264763',
  [Tile.cinderlands]: '#714a34',
  [Tile.blacklands]: '#2f2b3a',
  [Tile.crypt]: '#264763',
  [Tile.rising]: '#264763',
  [Tile.flood]: '#40748c',
  [Tile.shaft]: COLOURS.obstacle,
  [Tile.waking]: '#5b3479',
  [Tile.spill]: '#5b3479',
  [Tile.lane]: '#420f1a',
  [Tile.embers]: '#420f1a',
  [Tile.fire]: '#d0772b',
  [Tile.sprouts]: '#20342a',
  [Tile.brambles]: '#526a3c',
  [Tile.web]: '#77758a',
  [Tile.curse]: '#9863b3',
  [Tile.road]: '#adaebb',
  [Tile.well]: COLOURS.well,
  [Tile.vaultHatch]: COLOURS.well,
  [Tile.planks]: '#4a2b26',
  [Tile.doormat]: COLOURS.well,
  [Tile.hallWall]: COLOURS.wall,
  [Tile.logWall]: COLOURS.wall,
  [Tile.brickWall]: COLOURS.wall,
  [Tile.earthWall]: COLOURS.wall,
  [Tile.rootWall]: COLOURS.wall,
  [Tile.palaceWall]: COLOURS.wall,
  [Tile.earth]: '#25161a',
  [Tile.stubble]: '#4a2b26',
  [Tile.dreamBoards]: '#311b48',
  [Tile.palaceFloor]: '#2f2b3a',
  [Tile.paintedEgg]: COLOURS.egg,
  [Tile.hatchingEgg]: COLOURS.egg,
};

/** A picture of a part of the map, in art pixels. */
export interface Frame {
  width: number;
  height: number;
  /** The point of the map in its middle. */
  centre: Vector;
  /** How many tiles one pixel shows, along each side. A power of two. */
  scale: number;
}

/** The pixel of the frame that shows this point of the map, which may lie outside of it. */
export function pixelOf({ x, y }: Vector, { width, height, centre, scale }: Frame): Vector {
  const along = (value: number, from: number, size: number) =>
    Math.floor(value / scale) - Math.floor(from / scale) + Math.floor(size / 2);
  return { x: along(x, centre.x, width), y: along(y, centre.y, height) };
}

/** The point of the map that a point of the frame shows. */
export function pointAt({ x, y }: Vector, { width, height, centre, scale }: Frame): Vector {
  const along = (at: number, from: number, size: number) =>
    (at - Math.floor(size / 2) + Math.floor(from / scale)) * scale;
  return { x: along(x, centre.x, width), y: along(y, centre.y, height) };
}

/**
 * Where to draw a marker. Whoever is farther than the frame reaches is shown on its edge, which
 * tells the way to them.
 */
export function markerAt(position: Vector, frame: Frame, half = MARKER): Vector {
  const inside = (at: number, size: number) => Math.max(half + 1, Math.min(size - 2 - half, at));
  const { x, y } = pixelOf(position, frame);
  return { x: inside(x, frame.width), y: inside(y, frame.height) };
}

/** Whether a pixel is in the frame and not on its edge. */
const isInside = ({ x, y }: Vector, { width, height }: Frame) =>
  x > 0 && y > 0 && x < width - 1 && y < height - 1;

export function context(canvas: HTMLCanvasElement, width: number, height: number) {
  canvas.width = width;
  canvas.height = height;
  const result = canvas.getContext('2d');
  if (!result) throw new Error('Canvas 2D is not available');
  return result;
}

const colourOf = (tile: Tile) => GROUND[tile] ?? COLOURS.obstacle;
/** The red, green and blue of a colour such as `#e0dac8`. */
const channelsOf = (colour: string) =>
  [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));

/** One pixel for each tile. Those that nobody has seen are as dark as the outline. */
function drawMap(map: TileMap, isKnown: Exploration['isKnown']) {
  const { width, height, tiles } = map;
  const canvas = document.createElement('canvas');
  const target = context(canvas, width, height);
  // All pixels at once, because a million small rectangles would stop the game for a moment.
  const image = target.createImageData(width, height);
  const channels: number[][] = [];
  for (const tile of Object.values(Tile)) channels[tile] = [...channelsOf(colourOf(tile)), 255];
  const unknown = [...channelsOf(COLOURS.outline), 255];
  tiles.forEach((tile, i) => {
    const x = i % width;
    image.data.set((isKnown(x, (i - x) / width) ? channels[tile] : unknown) ?? [], i * 4);
  });
  target.putImageData(image, 0, 0);
  const set = ({ x, y, tile }: TileChange) => {
    // The map is shared with the scene, so the change is there when somebody sees it.
    if (!isKnown(x, y)) return;
    target.fillStyle = colourOf(tile);
    target.fillRect(x, y, 1, 1);
  };
  const reveal = (found: Vector[]) =>
    found.forEach(({ x, y }) => set({ x, y, tile: map.at(x, y) }));
  return { canvas, set, reveal };
}

/** The tiles of all chests in lairs. */
function chestsOf({ tiles, width }: { tiles: Uint8Array; width: number }) {
  const found: Vector[] = [];
  for (let at = tiles.indexOf(Tile.lairChest); at >= 0; at = tiles.indexOf(Tile.lairChest, at + 1))
    found.push({ x: at % width, y: Math.floor(at / width) });
  return found;
}

/** Another player in the same copy of the location. */
interface Other extends Vector {
  id: number;
  inParty: boolean;
}

/**
 * What both maps show: the ground, the party and the other players, the nemesis, a well that
 * overflows and the closed chests of lairs.
 */
export function createMapPicture(exploration: Exploration) {
  let map: ReturnType<typeof drawMap> | null = null;
  let party: Other[] = [];
  /** Everyone else, only in the Outlands. */
  let strangers: Other[] = [];
  /** Where the nemesis waits, which is always in the Outlands. */
  let nemesis: Vector | null = null;
  let location: Location | null = null;
  /** The tiles of the chests in lairs, and of those that are open. */
  let chests: Vector[] = [];
  let openChests: Vector[] = [];
  /** The well that overflows. On the edge, if it is far, to show the way to it. */
  let overflow: Vector | null = null;
  /** Changes together with the ground, so that a map knows when to draw it again. */
  let version = 0;

  exploration.onFound((found) => {
    map?.reveal(found);
    version++;
  });

  /** Two pixels next to the marker of the player, towards the top of the screen. */
  function drawPointer(target: CanvasRenderingContext2D, { x, y }: Vector, angle: number) {
    target.fillStyle = COLOURS.self;
    for (const away of [MARKER + 1, MARKER + 2])
      target.fillRect(
        x - Math.round(Math.sin(angle) * away),
        y - Math.round(Math.cos(angle) * away),
        1,
        1,
      );
  }

  function drawMarker(target: CanvasRenderingContext2D, { x, y }: Vector, colour: string) {
    const rectangle = (fill: string, half: number) => {
      target.fillStyle = fill;
      target.fillRect(x - half, y - half, 2 * half + 1, 2 * half + 1);
    };
    rectangle(COLOURS.outline, MARKER + 1);
    rectangle(colour, MARKER);
  }

  function drawCrown(target: CanvasRenderingContext2D, { x, y }: Vector) {
    // First the outline of every pixel, which the others then cover.
    for (const [colour, grow] of [
      [COLOURS.outline, 1],
      [COLOURS.nemesis, 0],
    ] as const) {
      target.fillStyle = colour;
      CROWN.forEach((row, dy) =>
        [...row].forEach((pixel, dx) => {
          if (pixel !== '#') return;
          target.fillRect(x - 2 + dx - grow, y - 2 + dy - grow, 1 + 2 * grow, 1 + 2 * grow);
        }),
      );
    }
  }

  /** The party comes last and so on top. */
  function others(): Other[] {
    const members = new Set(party.map(({ id }) => id));
    return [...strangers.filter(({ id }) => !members.has(id)), ...party];
  }

  return {
    receive(message: WorldMessage) {
      if (message.t === 'entered') {
        map = drawMap(
          new TileMap(message.width, message.height, message.tiles),
          exploration.isKnown,
        );
        party = [];
        strangers = [];
        location = message.location;
        overflow = null;
        chests = chestsOf(message);
        openChests = [];
        version++;
      }
      if (message.t === 'tiles') {
        for (const change of message.tiles) map?.set(change);
        version++;
      }
      if (message.t === 'chests') openChests = message.open;
      if (message.t === 'nemesis') nemesis = message.own;
      if (message.t === 'overflow') overflow = message.well;
      if (message.t === 'party')
        party = message.members
          .filter(({ isHere }) => isHere)
          .map(({ id, x, y }) => ({ id, x, y, inParty: true }));
      if (message.t === 'whereabouts')
        strangers = message.players.map(({ id, x, y }) => ({ id, x, y, inParty: false }));
    },
    /** The width and height of the map in tiles, or null before there is one. */
    size: () => map && { width: map.canvas.width, height: map.canvas.height },
    /**
     * Returns a function that draws a part of the map on this canvas, unless it shows the same
     * already. North is always up, so while the world is turned by `angle` a pointer shows what is
     * up on the screen. The player `chosen` stands out.
     */
    painter(target: CanvasRenderingContext2D) {
      let shown = '';
      return (frame: Frame, self: Vector, angle: number, chosen: number | null = null) => {
        if (!map) return;
        const { width, height, scale } = frame;
        const middle = markerAt(self, frame);
        const markers = others()
          // Only the party on the edge, or there would be a crowd.
          .filter((other) => other.inParty || isInside(pixelOf(other, frame), frame))
          .map(({ id, inParty, ...at }) => ({
            ...markerAt(at, frame),
            colour: id === chosen ? COLOURS.chosen : inParty ? COLOURS.party : COLOURS.other,
          }));
        const crown =
          nemesis && location === Location.outlands ? markerAt(nemesis, frame, 2) : null;
        const well = overflow && markerAt(overflow, frame);
        const corner = pixelOf({ x: 0, y: 0 }, frame);
        const closed = chests
          .filter(({ x, y }) => !openChests.some((open) => open.x === x && open.y === y))
          .map((chest) => pixelOf(chest, frame))
          .filter((at) => isInside(at, frame));
        // As many steps as the pointer has.
        const turned = Math.round(angle * 8);
        const next = JSON.stringify([
          [version, width, height, scale, turned],
          [corner, middle, markers, crown, well, closed],
        ]);
        if (next === shown) return;
        shown = next;
        target.fillStyle = exploration.isKnown(0, 0) ? COLOURS.obstacle : COLOURS.outline;
        target.fillRect(0, 0, width, height);
        // Many tiles in one pixel are mixed, or roads would fall apart.
        target.imageSmoothingEnabled = scale > 1;
        target.imageSmoothingQuality = 'medium';
        const { canvas } = map;
        target.drawImage(canvas, corner.x, corner.y, canvas.width / scale, canvas.height / scale);
        target.fillStyle = COLOURS.chest;
        // From afar they are a single pixel, or they would cover the zones.
        const [wide, high] = scale > 2 ? [1, 1] : [3, 2];
        for (const { x, y } of closed) target.fillRect(x - (wide >> 1), y, wide, high);
        if (crown) drawCrown(target, crown);
        if (well) drawMarker(target, well, COLOURS.overflow);
        for (const marker of markers) drawMarker(target, marker, marker.colour);
        drawMarker(target, middle, COLOURS.self);
        if (angle !== 0) drawPointer(target, middle, angle);
      };
    },
  };
}
export type MapPicture = ReturnType<typeof createMapPicture>;
