import { Tile, TileMap, type Vector } from '@damn/shared';

/** Drowners to shoot at. They stand still until monsters learn to move. */
export const MEADOW_MONSTERS: Vector[] = [
  { x: 41, y: 32 },
  { x: 43, y: 34 },
  { x: 23, y: 33 },
];

/** The test map everyone lands on until the town exists. The spawn point is its centre. */
export function createMeadow() {
  const map = new TileMap(64, 64);
  // A clearing fenced with trees, with a way out on each side.
  map.fill(Tile.tree, 16, 20, 32);
  map.fill(Tile.tree, 16, 46, 32);
  map.fill(Tile.tree, 16, 20, 1, 27);
  map.fill(Tile.tree, 47, 20, 1, 27);
  map.fill(Tile.grass, 31, 20, 2);
  map.fill(Tile.grass, 31, 46, 2);
  map.fill(Tile.grass, 16, 32, 1, 2);
  map.fill(Tile.grass, 47, 32, 1, 2);

  map.fill(Tile.cobble, 28, 36, 8, 7);
  // All 3 × 3 tiles, or the roof would hide whoever stands behind it.
  map.fill(Tile.wellRim, 31, 37, 3, 3);
  map.fill(Tile.well, 32, 39);
  return map;
}
