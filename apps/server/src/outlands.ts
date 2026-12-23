import {
  MONSTER_FREE,
  monsterLevelsAt,
  neighboursOf,
  Tile,
  TileMap,
  zoneAt,
  type MonsterKind,
  type Vector,
  type ZoneName,
} from '@damn/shared';
import { build, isIn, planLairs, type Lair } from './lairs.js';
import type { Spawn } from './monsters.js';
import { createNoise, createRandom } from './random.js';
import { pave, planRoads } from './roads.js';
import { isClear } from './route.js';

export const OUTLANDS_SIZE = 1024;
/** The starting point, on both axes. */
const CENTRE = OUTLANDS_SIZE / 2;
/** Every copy of the Outlands has the same map, so a place is the same place in each of them. */
const SEED = 22;
/** How far the ground of a zone reaches into the next one, in tiles. */
const RAGGEDNESS = 10;
/** Nothing but the well stands this close to the starting point, in tiles. */
const CLEARING = 14;
/** Tiles of thorns around the whole map. */
const HEDGE = 3;

interface Landscape {
  ground: Tile;
  /** What stands in the open. Repeated tiles are more common. */
  scattered: Tile[];
  /** The part of the open tiles that something stands on. */
  scatteredShare: number;
  /** What stands close together in thickets. */
  thicket: Tile[];
  thicketShare: number;
  /** The part of the zone covered by thickets, roughly. */
  thickets: number;
  /** Tiles per monster. */
  roominess: number;
}

const LANDSCAPES: Record<ZoneName, Landscape> = {
  Meadows: {
    ground: Tile.grass,
    scattered: [Tile.tree, Tile.grave, Tile.fence],
    scatteredShare: 0.02,
    thicket: [Tile.grave, Tile.grave, Tile.fence, Tile.tree],
    thicketShare: 0.14,
    thickets: 0.15,
    roominess: 170,
  },
  Deepwood: {
    ground: Tile.deepwood,
    scattered: [Tile.spruce, Tile.spruce, Tile.stump, Tile.mushrooms],
    scatteredShare: 0.035,
    thicket: [Tile.spruce],
    thicketShare: 0.45,
    thickets: 0.35,
    roominess: 155,
  },
  Mire: {
    ground: Tile.mire,
    scattered: [Tile.willow, Tile.reeds, Tile.reeds, Tile.sunkenSkull],
    scatteredShare: 0.03,
    thicket: [Tile.willow, Tile.reeds, Tile.reeds],
    thicketShare: 0.16,
    thickets: 0.25,
    roominess: 140,
  },
  Cinderlands: {
    ground: Tile.cinderlands,
    scattered: [Tile.burntTree, Tile.burntTree, Tile.cinders],
    scatteredShare: 0.025,
    // What is left of the villages.
    thicket: [Tile.chimney, Tile.cinders, Tile.cinders],
    thicketShare: 0.12,
    thickets: 0.2,
    roominess: 125,
  },
  Blacklands: {
    ground: Tile.blacklands,
    scattered: [Tile.obelisk, Tile.ribs, Tile.thorns],
    scatteredShare: 0.02,
    thicket: [Tile.thorns],
    thicketShare: 0.4,
    thickets: 0.2,
    // As far apart as `SOLITUDE` puts them.
    roominess: 256,
  },
};

/** Walkable scenery. */
const PLANTS = new Set<Tile>([Tile.mushrooms, Tile.reeds]);

/** The part of the monsters that are elite. */
const ELITE_SHARE = 0.03;
/** The part of the regular monsters that come from the zones next to theirs. */
const VISITOR_SHARE = 0.3;
/** How many minions follow a leader. Where there is no room for that many, no group lives. */
const MINIONS = { min: 3, max: 5 };
/** How far from their leader the minions live, in tiles. */
const GROUP_RADIUS = 2.2;
/**
 * No group, elite or visitor lives closer to the starting point, so that new characters meet single
 * and weak monsters first.
 */
const NOVICE = 40;
/** At most one monster or group lives in each square of this many tiles, so that they do not crowd. */
const TERRITORY = 8;
/**
 * Mighty monsters live only in every such row and column of these squares, so that whoever fights
 * one does not wake up the next.
 */
const SOLITUDE = 2;

/** Tiles from the starting point to the middle of a tile. */
const distanceOf = (x: number, y: number) =>
  // Several times faster than `Math.hypot`, and the map has a million tiles.
  Math.sqrt((x + 0.5 - CENTRE) ** 2 + (y + 0.5 - CENTRE) ** 2);

/** Generates the open world. From every walkable tile there is a way to all the others. */
export function generateOutlands(seed: number, lairs: readonly Lair[] = []) {
  const random = createRandom(seed);
  const pick = (tiles: Tile[]) => tiles[Math.floor(random() * tiles.length)] as Tile;
  const borders = createNoise(random, OUTLANDS_SIZE, 20);
  const thickets = createNoise(random, OUTLANDS_SIZE, 9);
  const ponds = createNoise(random, OUTLANDS_SIZE, 8);
  const landscapeAt = (x: number, y: number) => {
    const shift = (borders(x, y) * 2 - 1) * RAGGEDNESS;
    return LANDSCAPES[zoneAt(distanceOf(x, y) + shift).name];
  };

  const map = new TileMap(OUTLANDS_SIZE, OUTLANDS_SIZE);
  map.fill(Tile.thorns, 0, 0, OUTLANDS_SIZE, OUTLANDS_SIZE);
  for (let y = HEDGE; y < OUTLANDS_SIZE - HEDGE; y++)
    for (let x = HEDGE; x < OUTLANDS_SIZE - HEDGE; x++) {
      const landscape = landscapeAt(x, y);
      const { ground, scattered, scatteredShare, thicket, thicketShare } = landscape;
      const inThicket = thickets(x, y) > 0.5 + (0.5 - landscape.thickets) * 0.7;
      let tile = ground;
      if (distanceOf(x, y) < CLEARING) tile = ground;
      else if (ground === Tile.mire && ponds(x, y) > 0.66) tile = Tile.bog;
      else if (random() < (inThicket ? thicketShare : scatteredShare))
        tile = pick(inThicket ? thicket : scattered);
      map.fill(tile, x, y);
    }

  const groundAt = (x: number, y: number) => landscapeAt(x, y).ground;
  // Before the well and the lairs, which nothing may cut through.
  pave(map, planRoads(CENTRE, seed + 3, lairs), seed + 4, groundAt);

  // The well back to town, below the starting point.
  map.fill(Tile.cobble, CENTRE - 4, CENTRE + 4, 8, 7);
  // All 3 × 3 tiles, or the roof would hide whoever stands behind it.
  map.fill(Tile.footprint, CENTRE - 1, CENTRE + 5, 3, 3);
  map.fill(Tile.well, CENTRE, CENTRE + 7);

  for (const lair of lairs) build(map, lair, groundAt);
  const open = reachable(map, { x: CENTRE, y: CENTRE });
  for (const lair of lairs) clearWay(map, lair, open, groundAt);

  // Places nobody can get to become part of the thicket around them.
  const reached = reachable(map, { x: CENTRE, y: CENTRE });
  for (let y = 0; y < OUTLANDS_SIZE; y++)
    for (let x = 0; x < OUTLANDS_SIZE; x++)
      if (!map.isSolid(x, y) && !reached[y * OUTLANDS_SIZE + x])
        map.fill(pick(landscapeAt(x, y).thicket.filter(isObstacle)), x, y);
  return map;
}

/** Whether nobody can walk through it, unlike reeds. */
function isObstacle(tile: Tile) {
  return new TileMap(1, 1, Uint8Array.of(tile)).isSolid(0, 0);
}

/**
 * Clears a way from the building towards the starting point, up to the first of the `open` tiles
 * that can be reached from there. Otherwise a thicket could close the building off.
 */
function clearWay(
  map: TileMap,
  lair: Lair,
  open: Uint8Array,
  groundAt: (x: number, y: number) => Tile,
) {
  // The corners of the yard, of which the one nearest to the starting point leads there.
  const corners = [lair.left - 1, lair.left + lair.width].flatMap((x) =>
    [lair.top - 1, lair.top + lair.height].map((y) => ({ x, y })),
  );
  let at = corners.reduce((best, corner) =>
    distanceOf(corner.x, corner.y) < distanceOf(best.x, best.y) ? corner : best,
  );
  while (!open[at.y * map.width + at.x]) {
    map.fill(groundAt(at.x, at.y), at.x, at.y);
    const dx = CENTRE - at.x;
    const dy = CENTRE - at.y;
    // One axis at a time, so that the tiles touch with their sides.
    at =
      Math.abs(dx) > Math.abs(dy)
        ? { x: at.x + Math.sign(dx), y: at.y }
        : { x: at.x, y: at.y + Math.sign(dy) };
  }
}

/** Marks with 1 every tile a character can walk to from this point. */
export function reachable(map: TileMap, from: Vector) {
  const reached = new Uint8Array(map.width * map.height);
  // Every tile gets in at most once.
  const queue = new Int32Array(reached.length);
  let length = 0;
  const add = (x: number, y: number) => {
    const tile = y * map.width + x;
    reached[tile] = 1;
    queue[length++] = tile;
  };
  const visit = (x: number, y: number) => {
    if (!reached[y * map.width + x] && !map.isSolid(x, y)) add(x, y);
  };
  add(Math.floor(from.x), Math.floor(from.y));
  for (let i = 0; i < length; i++) {
    const tile = queue[i] ?? 0;
    const x = tile % map.width;
    const y = (tile - x) / map.width;
    visit(x + 1, y);
    visit(x - 1, y);
    visit(x, y + 1);
    visit(x, y - 1);
  }
  return reached;
}

/** Where monsters live. The farther from the starting point, the stronger and the denser. */
export function populate(map: TileMap, seed: number, lairs: readonly Lair[] = []): Spawn[] {
  const random = createRandom(seed);
  // Separate, so that groups do not change where the other monsters live.
  const randomGroup = createRandom(seed + 1);
  // The same for who comes from another zone and for the levels.
  const randomKind = createRandom(seed + 2);
  const spawns: Spawn[] = lairs.flatMap((lair) => lair.spawns);
  let groups = 0;
  for (let top = 0; top < OUTLANDS_SIZE; top += TERRITORY)
    for (let left = 0; left < OUTLANDS_SIZE; left += TERRITORY) {
      const x = left + Math.floor(random() * TERRITORY);
      const y = top + Math.floor(random() * TERRITORY);
      const distance = distanceOf(x, y);
      const zone = zoneAt(distance);
      const { name, monsters, elite, group, mighty } = zone;
      const neighbours = neighboursOf(zone);
      const { min, max } = monsterLevelsAt(distance);
      // All drawn before anything is skipped, so that a lair changes only the place it stands on.
      const isAlone = mighty.length > 0;
      const isCrowded = isAlone && [left, top].some((at) => (at / TERRITORY) % SOLITUDE !== 0);
      const ground = (TERRITORY * (isAlone ? SOLITUDE : 1)) ** 2;
      const isEmpty = random() > ground / LANDSCAPES[name].roominess || isCrowded;
      const residents: readonly MonsterKind[] = isAlone ? mighty : monsters;
      const regular = residents[Math.floor(random() * residents.length)] as MonsterKind;
      const isElite = random() < ELITE_SHARE && distance >= NOVICE;
      const isVisitor = randomKind() < VISITOR_SHARE && distance >= NOVICE;
      const visitor = neighbours[Math.floor(randomKind() * neighbours.length)] ?? regular;
      const level = min + Math.floor(randomKind() * (max - min + 1));
      if (isEmpty) continue;
      const tile = map.at(x, y);
      // Nor among plants, which would hide whoever lives there, nor in the way of those in a hurry.
      const isTaken = map.isSolid(x, y) || PLANTS.has(tile) || tile === Tile.road;
      if (distance < MONSTER_FREE || isTaken) continue;
      // With room for the minions of a group.
      if (lairs.some((lair) => isIn(lair, { x, y }, 3))) continue;
      const kind = isElite ? elite : isVisitor ? visitor : regular;
      // Its body is in the middle of the tile.
      const home = { x: x + 0.5, y: y + 0.7, kind, level };
      if (group && !isElite && distance >= NOVICE && randomGroup() < group.share) {
        const leader = { ...home, kind: group.leader, group: groups + 1 };
        const minions = minionsOf(leader, group.minion, map, randomGroup);
        if (minions.length >= MINIONS.min) {
          spawns.push(leader, ...minions);
          groups++;
          continue;
        }
      }
      spawns.push(home);
    }
  return spawns;
}

/** Places the minions in a ragged circle around their leader, except where something stands. */
function minionsOf(leader: Spawn, kind: MonsterKind, map: TileMap, random: () => number) {
  const count = MINIONS.min + Math.floor(random() * (MINIONS.max - MINIONS.min + 1));
  const turn = random();
  return Array.from({ length: count }, (_, i) => {
    const angle = ((i + turn) / count) * 2 * Math.PI;
    const away = GROUP_RADIUS * (0.7 + 0.3 * random());
    const x = leader.x + Math.cos(angle) * away;
    const y = leader.y + Math.sin(angle) * away;
    return { ...leader, kind, x, y };
  }).filter((home) => isClear(map, leader, home));
}

/** Generated for the first copy and then reused. */
let generated: { map: TileMap; monsters: Spawn[]; lairs: Lair[] } | null = null;

/** The map and the monsters for a new copy of the Outlands. */
export function createOutlands() {
  if (!generated) {
    const lairs = planLairs(CENTRE, SEED);
    const map = generateOutlands(SEED, lairs);
    generated = { map, monsters: populate(map, SEED, lairs), lairs };
  }
  const { map, monsters, lairs } = generated;
  return { map: new TileMap(map.width, map.height, map.tiles.slice()), monsters, lairs };
}
