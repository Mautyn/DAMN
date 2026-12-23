import { Location, Tile, TileMap, type TileChange, type Vector } from '@damn/shared';
import type { WorldMessage } from './connection.js';
import type { Exploration } from './exploration.js';
import { el } from './ui/components.js';

/** In art pixels. One is one tile. Low screens have room for less height, see `.minimap`. */
const SIZE = { width: 79, height: 41 };
/** Half of a marker without its middle pixel and its outline. */
const MARKER = 1;

/** The crown of the nemesis. */
const CROWN = ['#...#', '##.##', '#####', '#####'];

/** Everything from the palette. */
const COLOURS = {
  self: '#e0dac8',
  party: '#e0ae3e',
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

/**
 * Where to draw a marker on the minimap, whose middle is at `centre`. Whoever is farther than it
 * reaches is shown on its edge, which tells the way to them.
 */
export function markerAt(
  position: Vector,
  centre: Vector,
  height = SIZE.height,
  half = MARKER,
): Vector {
  const along = (value: number, from: number, size: number) => {
    const room = half + 1;
    const at = Math.floor(value) - Math.floor(from) + Math.floor(size / 2);
    return Math.max(room, Math.min(size - 1 - room, at));
  };
  return {
    x: along(position.x, centre.x, SIZE.width),
    y: along(position.y, centre.y, height),
  };
}

function context(canvas: HTMLCanvasElement, width: number, height: number) {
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

/**
 * The map around the player, with markers for the party, the nemesis, a well that overflows and the
 * closed chests of lairs.
 */
export function createMinimap(exploration: Exploration) {
  const canvas = el('canvas', 'minimap');
  canvas.role = 'img';
  canvas.ariaLabel = 'Minimap';
  const target = context(canvas, SIZE.width, SIZE.height);
  let map: ReturnType<typeof drawMap> | null = null;
  let party: Vector[] = [];
  /** Where the nemesis waits, which is always in the Outlands. */
  let nemesis: Vector | null = null;
  let location: Location | null = null;
  /** The tiles of the chests in lairs, and of those that are open. */
  let chests: Vector[] = [];
  let openChests: Vector[] = [];
  /** The well that overflows. On the edge, if it is far, to show the way to it. */
  let overflow: Vector | null = null;
  /** What is shown, because this is called on every frame. */
  let shown = '';

  exploration.onFound((found) => {
    map?.reveal(found);
    shown = '';
  });

  new ResizeObserver(() => {
    if (canvas.clientWidth === 0) return;
    const height = Math.round((canvas.clientHeight / canvas.clientWidth) * SIZE.width);
    if (canvas.height === height) return;
    canvas.height = height;
    shown = '';
  }).observe(canvas);

  /** Two pixels next to the marker of the player, towards the top of the screen. */
  function drawPointer({ x, y }: Vector, angle: number) {
    target.fillStyle = COLOURS.self;
    for (const away of [MARKER + 1, MARKER + 2])
      target.fillRect(
        x - Math.round(Math.sin(angle) * away),
        y - Math.round(Math.cos(angle) * away),
        1,
        1,
      );
  }

  function drawMarker({ x, y }: Vector, colour: string) {
    const rectangle = (fill: string, half: number) => {
      target.fillStyle = fill;
      target.fillRect(x - half, y - half, 2 * half + 1, 2 * half + 1);
    };
    rectangle(COLOURS.outline, MARKER + 1);
    rectangle(colour, MARKER);
  }

  function drawCrown({ x, y }: Vector) {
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

  return {
    root: canvas,
    receive(message: WorldMessage) {
      if (message.t === 'entered') {
        map = drawMap(
          new TileMap(message.width, message.height, message.tiles),
          exploration.isKnown,
        );
        party = [];
        location = message.location;
        overflow = null;
        chests = chestsOf(message);
        openChests = [];
        shown = '';
      }
      if (message.t === 'tiles') {
        for (const change of message.tiles) map?.set(change);
        shown = '';
      }
      if (message.t === 'chests') openChests = message.open;
      if (message.t === 'nemesis') nemesis = message.own;
      if (message.t === 'overflow') overflow = message.well;
      if (message.t === 'party') party = message.members.filter(({ isHere }) => isHere);
    },
    /**
     * `centre` is where the player is, or null before that is known. North is always up, so while
     * the world is turned by `angle` a pointer shows what is up on the screen.
     */
    update(centre: Vector | null, angle: number) {
      if (!map || !centre) return;
      const middle = markerAt(centre, centre, canvas.height);
      const markers = party.map((member) => markerAt(member, centre, canvas.height));
      const crown =
        nemesis && location === Location.outlands
          ? markerAt(nemesis, centre, canvas.height, 2)
          : null;
      const well = overflow && markerAt(overflow, centre, canvas.height);
      const left = middle.x - Math.floor(centre.x);
      const top = middle.y - Math.floor(centre.y);
      // Only those that fit, or there would be a crowd on the edge.
      const closed = chests
        .filter(({ x, y }) => !openChests.some((open) => open.x === x && open.y === y))
        .map(({ x, y }) => ({ x: x + left, y: y + top }))
        .filter(({ x, y }) => x > 0 && y > 0 && x < SIZE.width - 1 && y < canvas.height - 1);
      // As many steps as the pointer has.
      const next = JSON.stringify([left, top, markers, crown, well, closed, Math.round(angle * 8)]);
      if (next === shown) return;
      shown = next;
      target.fillStyle = exploration.isKnown(0, 0) ? COLOURS.obstacle : COLOURS.outline;
      target.fillRect(0, 0, SIZE.width, canvas.height);
      target.drawImage(map.canvas, left, top);
      target.fillStyle = COLOURS.chest;
      for (const { x, y } of closed) target.fillRect(x - 1, y, 3, 2);
      if (crown) drawCrown(crown);
      if (well) drawMarker(well, COLOURS.overflow);
      for (const marker of markers) drawMarker(marker, COLOURS.party);
      drawMarker(middle, COLOURS.self);
      if (angle !== 0) drawPointer(middle, angle);
    },
  };
}
