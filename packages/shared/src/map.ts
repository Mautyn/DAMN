/** One byte per tile on the wire. */
export const Tile = {
  grass: 0,
  cobble: 1,
  tree: 2,
  well: 3,
  /** The rest of the space taken by an object bigger than one tile. */
  footprint: 4,
  cottage: 5,
  ruin: 6,
  vault: 7,
  rankingBoard: 8,
  lamp: 9,
  grave: 10,
  fence: 11,
  /** Like `footprint`, but with grass around the object instead of cobble. */
  grassFootprint: 12,

  // The ground of the farther zones of the Outlands. The Meadows are grass.
  deepwood: 13,
  mire: 14,
  /** Shallow water of the Mire, which can be walked through. */
  bog: 15,
  cinderlands: 16,
  blacklands: 17,

  // Scenery, each on the ground of its own zone.
  spruce: 18,
  stump: 19,
  mushrooms: 20,
  willow: 21,
  reeds: 22,
  sunkenSkull: 23,
  burntTree: 24,
  chimney: 25,
  cinders: 26,
  obelisk: 27,
  ribs: 28,
  thorns: 29,

  // The inside of the vault.
  chest: 30,
  vaultWall: 31,

  // Dungeons. The others stand on the ground of their zones.
  wall: 32,
  /** The floor of the Sunken Crypt and what stands on it. */
  crypt: 33,
  pillar: 34,
  tomb: 35,

  // The lairs of the Outlands.
  logWall: 36,
  brickWall: 37,
  planks: 38,
  barrel: 39,
  anvil: 40,
  /** Opens when the miniboss of its lair dies, see the message `chests`. */
  lairChest: 41,

  // Changed during a fight with a boss, see the message `tiles`.
  /** Bars in the door of the arena. */
  gate: 42,
  /** The floor that is about to be flooded. Harmless. */
  rising: 43,
  /** Deep water, which hurts whoever stands in it. */
  flood: 44,
  /** Where a boss is about to charge. Harmless until it runs past. */
  lane: 45,

  /** A nest of twigs and bones in Striga’s Nest. */
  nest: 46,

  /** The mouth of a well in the floor of an arena. */
  shaft: 47,
  /** The ground around a mouth that something is about to burst out of. Harmless. */
  waking: 48,

  /** Old roads of the Outlands, on which players walk faster, see `stride`. */
  road: 49,

  // The market of Wellrim. Its barrels are the ones of the lairs.
  inn: 50,
  innSign: 51,
  smithy: 52,
  smithySign: 53,
  stallFood: 54,
  stallMagic: 55,
  stallCloth: 56,
  stallFruit: 57,
  /** Unlike other trees it has a footprint, because its crown would hide whoever is behind it. */
  linden: 58,
  flowerbed: 59,
  bench: 60,
  cart: 61,
  crate: 62,
  signpost: 63,
  flowers: 64,
  /** The home of the cat, which walks around on its own. See `apps/client/src/catLife.ts`. */
  cat: 65,

  // The furniture of the vault. Its crates and barrels are the ones of the market.
  brazier: 66,
  vaultShelf: 67,
  armourStand: 68,
  goldHeap: 69,

  // The dungeons of each zone: floors, walls and what stands there, on any of the floors.
  earth: 100,
  stubble: 101,
  dreamBoards: 102,
  palaceFloor: 103,
  earthWall: 104,
  rootWall: 105,
  palaceWall: 106,
  hay: 107,
  giantMushroom: 108,
  cobweb: 109,
  sheaf: 110,
  dragonGold: 111,
  candles: 112,
  bones: 113,
  roots: 114,
  bed: 115,
  goldenKnight: 116,
  // The secrets of dungeons, see `Secret` in dungeon.ts.
  /** Shuts the room of a secret boss, until it falls down. */
  crackedWall: 90,
  paintedEgg: 91,
  /** Someone has touched it. */
  hatchingEgg: 92,
  /** The way back to town. */
  vaultHatch: 70,
  weaponRack: 71,
  sacks: 72,
  goldPile: 73,
  /** Floor that a slanted wall of the vault runs across, so nobody can stand on it. */
  vaultEdge: 74,

  // A well that overflows in the Outlands, see `OverflowStage`.
  /** Like `footprint`, but with cursed water around the object. */
  spillFootprint: 119,
  overflowingWell: 120,
  /** Shallow cursed water around it. Harmless. */
  spill: 121,

  /** The house in town with the daily missions, and what is inside. */
  mootHall: 130,
  hallWall: 131,
  /** In front of the door back to town. */
  doormat: 132,
  /** The man who gives the missions, behind his desk. */
  reeve: 133,
  hearth: 134,
  hallTable: 135,
  stool: 136,
  /** Like `footprint`, but with planks around the object. */
  planksFootprint: 137,

  // What the rites of bosses do to the floor of an arena, see `HAZARDS`.
  /** About to burn. Harmless. */
  embers: 160,
  fire: 161,
  /** Something is about to grow here. Harmless. */
  sprouts: 162,
  brambles: 163,
  web: 164,
  /** Darkness that hurts. Announced by `waking`. */
  curse: 165,
} as const;
export type Tile = (typeof Tile)[keyof typeof Tile];

/**
 * Ground, low plants and the home of the cat that can be walked through. Everything else is an object that stands in the
 * way, given by its bottom middle tile.
 */
const WALKABLE = new Set<Tile>([
  Tile.mushrooms,
  Tile.reeds,
  Tile.flowers,
  Tile.cat,
  Tile.doormat,
  Tile.grass,
  Tile.cobble,
  Tile.deepwood,
  Tile.mire,
  Tile.bog,
  Tile.cinderlands,
  Tile.blacklands,
  Tile.crypt,
  Tile.planks,
  Tile.rising,
  Tile.flood,
  Tile.lane,
  Tile.shaft,
  Tile.waking,
  Tile.road,
  Tile.spill,
  Tile.earth,
  Tile.stubble,
  Tile.dreamBoards,
  Tile.palaceFloor,
  Tile.embers,
  Tile.fire,
  Tile.sprouts,
  Tile.brambles,
  Tile.web,
  Tile.curse,
]);

/**
 * Width and depth in tiles of the objects that take more than one, by their bottom middle tile. The
 * rest of the space is a footprint.
 */
const SIZES = new Map<Tile, [width: number, depth: number]>([
  [Tile.well, [3, 3]],
  [Tile.overflowingWell, [3, 3]],
  [Tile.vault, [5, 4]],
  [Tile.chest, [3, 2]],
  [Tile.rankingBoard, [3, 2]],
  [Tile.cottage, [3, 3]],
  [Tile.ruin, [3, 3]],
  [Tile.inn, [7, 5]],
  [Tile.smithy, [5, 4]],
  [Tile.stallFood, [3, 3]],
  [Tile.stallMagic, [3, 3]],
  [Tile.stallCloth, [3, 3]],
  [Tile.stallFruit, [3, 3]],
  [Tile.flowerbed, [3, 1]],
  [Tile.cart, [3, 2]],
  [Tile.linden, [3, 3]],
  [Tile.vaultShelf, [3, 1]],
  [Tile.goldHeap, [3, 1]],
  [Tile.weaponRack, [3, 1]],
  [Tile.mootHall, [7, 5]],
  [Tile.reeve, [3, 2]],
  [Tile.hearth, [3, 1]],
  [Tile.hallTable, [5, 2]],
]);
const ONE_TILE = [1, 1] as const;

/** The space that an object takes on the ground, in tiles. */
export const sizeOf = (tile: Tile) => SIZES.get(tile) ?? ONE_TILE;

/** The ground of an instance. Tile (x, y) covers the square from (x, y) to (x + 1, y + 1). */
export class TileMap {
  constructor(
    readonly width: number,
    readonly height: number,
    /** Row by row, `width × height` long. */
    readonly tiles: Uint8Array = new Uint8Array(width * height),
  ) {}

  /**
   * Nobody can walk or look out of the world. Outside the map whatever fences its edge goes on
   * forever, and where nothing does, there is forest.
   */
  at(x: number, y: number): Tile {
    if (x >= 0 && y >= 0 && x < this.width && y < this.height)
      return this.tiles[y * this.width + x] as Tile;
    const edgeX = Math.max(0, Math.min(this.width - 1, x));
    const edgeY = Math.max(0, Math.min(this.height - 1, y));
    const edge = this.tiles[edgeY * this.width + edgeX] as Tile | undefined;
    return edge === undefined || WALKABLE.has(edge) ? Tile.tree : edge;
  }

  isSolid(x: number, y: number) {
    return !WALKABLE.has(this.at(x, y));
  }

  /** Fills a rectangle of tiles that lies inside the map. */
  fill(tile: Tile, left: number, top: number, width = 1, height = 1) {
    for (let y = top; y < top + height; y++)
      this.tiles.fill(tile, y * this.width + left, y * this.width + left + width);
  }
}
