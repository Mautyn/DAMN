/** One byte per tile on the wire. */
export const Tile = { grass: 0, cobble: 1, tree: 2, well: 3, wellRim: 4 } as const;
export type Tile = (typeof Tile)[keyof typeof Tile];

/** `well` is the bottom middle tile of the well and `wellRim` the rest of the space it takes. */
const SOLID = new Set<Tile>([Tile.tree, Tile.well, Tile.wellRim]);

/** The ground of an instance. Tile (x, y) covers the square from (x, y) to (x + 1, y + 1). */
export class TileMap {
  constructor(
    readonly width: number,
    readonly height: number,
    /** Row by row, `width × height` long. */
    readonly tiles: Uint8Array = new Uint8Array(width * height),
  ) {}

  /** Everything outside the map is forest, so nobody can walk or look out of the world. */
  at(x: number, y: number): Tile {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return Tile.tree;
    return this.tiles[y * this.width + x] as Tile;
  }

  isSolid(x: number, y: number) {
    return SOLID.has(this.at(x, y));
  }

  /** Fills a rectangle of tiles that lies inside the map. */
  fill(tile: Tile, left: number, top: number, width = 1, height = 1) {
    for (let y = top; y < top + height; y++)
      this.tiles.fill(tile, y * this.width + left, y * this.width + left + width);
  }
}
