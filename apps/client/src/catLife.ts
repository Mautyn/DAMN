import { sizeOf, Tile, type TileMap, type Vector } from '@damn/shared';
import { hash } from './hash.js';

/**
 * Where the cat lies on an object, in pixels of its picture, from the bottom middle. A test checks
 * that there is something under its paws, so it fails when a new picture needs another place.
 */
export const PERCHES: Partial<Record<Tile, { x: number; height: number }>> = {
  [Tile.bench]: { x: 0, height: 9 },
  [Tile.rankingBoard]: { x: 13, height: 44 },
  [Tile.stallFood]: { x: -4, height: 46 },
  [Tile.stallMagic]: { x: 0, height: 42 },
  [Tile.stallCloth]: { x: -8, height: 45 },
  [Tile.stallFruit]: { x: 4, height: 47 },
  [Tile.cottage]: { x: -4, height: 48 },
  [Tile.tallCottage]: { x: 0, height: 60 },
  [Tile.longCottage]: { x: 0, height: 48 },
  [Tile.hut]: { x: 0, height: 36 },
  [Tile.cart]: { x: -3, height: 30 },
  [Tile.haystack]: { x: 0, height: 26 },
  [Tile.woodpile]: { x: -2, height: 22 },
  [Tile.crate]: { x: 0, height: 17 },
  [Tile.barrel]: { x: 0, height: 19 },
};
/** It sits on the ground by these. */
const PLACES = new Set<Tile>([Tile.cat, Tile.lamp]);

/** Every so many seconds it goes somewhere else. */
const PERIOD = 40;
/** The farthest it goes from home, in tiles on the way. */
const RANGE = 22;
/** Tiles per second. */
const SPEED = 3;
const JUMP_SECONDS = 0.5;
/** How long it stretches before it goes. */
const STRETCH_SECONDS = 1.5;
/** From the start of a nap: it sits, then it lies, then it sleeps. */
const NAP = { lies: 3, sleeps: 8 };
/** What it does in turns when it does not feel like sleeping. */
const AWAKE = ['sit', 'groom', 'sit', 'lie', 'lie'] as const;
const AWAKE_SECONDS = 4;
/** Distance between the checked points of a straight line, in tiles. */
const STEP = 0.2;
/** Half of the width that it needs to pass, in tiles. */
const HALF_WIDTH = 0.25;

type Action = 'walk' | 'jump' | 'stretch' | 'sit' | 'groom' | 'lie' | 'sleep';
/** An object with its bottom middle tile. */
interface Place {
  tile: Tile;
  x: number;
  y: number;
}
interface Spot {
  /** On the ground, where it sits or jumps from. */
  foot: Vector;
  perch: Place | null;
}
export interface CatState extends Spot {
  action: Action;
  /** 0 on the ground, 1 on the perch. */
  up: number;
  /** Where it goes, as a direction in the world. */
  heading: Vector;
}

const NOWHERE: Vector = { x: 0, y: 0 };
const NEIGHBOURS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;
const middle = (x: number, y: number): Vector => ({ x: x + 0.5, y: y + 0.5 });

/** Whether the cat can walk straight from one point to the other. */
function isClear(map: TileMap, from: Vector, to: Vector) {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / STEP);
  for (let i = 0; i <= steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / (steps || 1);
    const y = from.y + ((to.y - from.y) * i) / (steps || 1);
    for (const dx of [-HALF_WIDTH, HALF_WIDTH])
      for (const dy of [-HALF_WIDTH, HALF_WIDTH])
        if (map.isSolid(Math.floor(x + dx), Math.floor(y + dy))) return false;
  }
  return true;
}

/** The tiles within `range` steps of a point, each with the next one on the way to it. */
function waysTo(map: TileMap, end: Vector, range: number) {
  const key = (x: number, y: number) => y * map.width + x;
  const start = { x: Math.floor(end.x), y: Math.floor(end.y), steps: 0 };
  const next = new Map([[key(start.x, start.y), start]]);
  const queue = [start];
  for (const tile of queue) {
    if (tile.steps === range) continue;
    for (const [dx, dy] of NEIGHBOURS) {
      const [x, y] = [tile.x + dx, tile.y + dy];
      // Outside the map everything is solid.
      if (map.isSolid(x, y) || next.has(key(x, y))) continue;
      next.set(key(x, y), tile);
      queue.push({ x, y, steps: tile.steps + 1 });
    }
  }
  return (point: Vector) => next.get(key(Math.floor(point.x), Math.floor(point.y)));
}

/** The corners of the way between two points, with both of them. */
function route(map: TileMap, from: Vector, to: Vector) {
  const next = waysTo(map, to, Infinity);
  const tiles = [from];
  for (let at = next(from); at && at.steps > 0; at = next(at)) tiles.push(middle(at.x, at.y));
  tiles.push(to);
  const corners = [from];
  for (let i = 0; i < tiles.length - 1;) {
    let farthest = i + 1;
    while (tiles[farthest + 1] && isClear(map, tiles[i] as Vector, tiles[farthest + 1] as Vector))
      farthest++;
    corners.push(tiles[farthest] as Vector);
    i = farthest;
  }
  return corners;
}

const lengthOf = (corners: Vector[]) =>
  corners.reduce((sum, { x, y }, i) => {
    const before = corners[i - 1];
    return before ? sum + Math.hypot(x - before.x, y - before.y) : 0;
  }, 0);

/** Everything the cat likes that it can reach from home, by kind. */
function spotsOf(map: TileMap, home: Vector) {
  const next = waysTo(map, home, RANGE);
  const spots = new Map<Tile, Spot[]>();
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      const tile = map.at(x, y);
      const isPerch = !!PERCHES[tile];
      if (!isPerch && !PLACES.has(tile)) continue;
      // In front of it, or else next to it.
      const side = (sizeOf(tile)[0] + 1) / 2;
      const feet =
        tile === Tile.cat
          ? [middle(x, y)]
          : [middle(x, y + 1), middle(x - side, y), middle(x + side, y)];
      const foot = feet.find((point) => next(point));
      if (!foot) continue;
      const spot = { foot, perch: isPerch ? { tile, x, y } : null };
      spots.set(tile, [...(spots.get(tile) ?? []), spot]);
    }
  return [...spots.values()];
}

function findHome(map: TileMap) {
  const index = map.tiles.indexOf(Tile.cat);
  return index < 0 ? null : middle(index % map.width, Math.floor(index / map.width));
}

/**
 * What the cat of Wellrim does. It depends on the time alone, so everyone sees the same cat and the
 * server does not have to know about it. Returns null for a map without a cat.
 */
export function createCatLife(map: TileMap) {
  const home = findHome(map);
  if (!home) return null;
  const kinds = spotsOf(map, home);
  /** Kinds first, or it would only ever sit by lamps, because there are so many of them. */
  const spotIn = (period: number) => {
    const spots = kinds[hash(period, 1) % kinds.length] as Spot[];
    return spots[hash(period, 2) % spots.length] as Spot;
  };
  let trip = { period: NaN, corners: [] as Vector[], length: 0 };

  function rest(spot: Spot, period: number, seconds: number, left: number): CatState {
    const state = { ...spot, up: spot.perch ? 1 : 0, heading: NOWHERE };
    if (left < STRETCH_SECONDS) return { ...state, action: 'stretch' };
    // High up it mostly sleeps, and among people it rarely does.
    const naps = hash(period, 3) % 4 < (spot.perch ? 3 : 1);
    if (!naps) {
      const turn = Math.floor(seconds / AWAKE_SECONDS) % AWAKE.length;
      return { ...state, action: AWAKE[turn] as Action };
    }
    const { lies, sleeps } = NAP;
    return { ...state, action: seconds < lies ? 'sit' : seconds < sleeps ? 'lie' : 'sleep' };
  }

  /** Seconds since any moment that is the same for everyone. */
  return (time: number): CatState => {
    const period = Math.floor(time / PERIOD);
    let seconds = time - period * PERIOD;
    const from = spotIn(period - 1);
    const to = spotIn(period);
    if (from === to) return rest(to, period, seconds, PERIOD - seconds);

    const heading = { x: to.foot.x - from.foot.x, y: to.foot.y - from.foot.y };
    if (from.perch) {
      if (seconds < JUMP_SECONDS)
        return { ...from, action: 'jump', up: 1 - seconds / JUMP_SECONDS, heading };
      seconds -= JUMP_SECONDS;
    }

    if (trip.period !== period) {
      const corners = route(map, from.foot, to.foot);
      trip = { period, corners, length: lengthOf(corners) };
    }
    let distance = seconds * SPEED;
    if (distance < trip.length)
      for (const [i, end] of trip.corners.entries()) {
        const start = trip.corners[i - 1];
        if (!start) continue;
        const way = { x: end.x - start.x, y: end.y - start.y };
        const length = Math.hypot(way.x, way.y);
        if (distance < length) {
          const part = distance / length;
          const foot = { x: start.x + way.x * part, y: start.y + way.y * part };
          return { foot, perch: null, action: 'walk', up: 0, heading: way };
        }
        distance -= length;
      }
    seconds -= trip.length / SPEED;

    if (to.perch) {
      if (seconds < JUMP_SECONDS)
        return { ...to, action: 'jump', up: Math.max(0, seconds / JUMP_SECONDS), heading };
      seconds -= JUMP_SECONDS;
    }
    return rest(to, period, seconds, (period + 1) * PERIOD - time);
  };
}
