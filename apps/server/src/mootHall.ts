import { Tile, TileMap } from '@damn/shared';

const LEGEND: Record<string, Tile> = {
  '.': Tile.planks,
  '#': Tile.planksFootprint,
  H: Tile.hallWall,
  R: Tile.reeve,
  F: Tile.hearth,
  T: Tile.hallTable,
  M: Tile.doormat,
  o: Tile.barrel,
  s: Tile.stool,
};

/**
 * The inside of the Moot Hall. Players enter in the middle, within reach of neither the reeve nor
 * the door. A letter is the bottom middle tile of an object. The rest of the space it takes is `#`.
 * The front of the wall in the back is two tiles high. The door, the hide on the floor and what
 * hangs on the wall are not tiles, see `apps/client/src/hallDecorations.ts`.
 */
const HALL = `
HHHHHHHHHHHHHHHHHHH
HHHHHHHHHHHHHHHHHHH
HHHHHHHHHHHHHHHHHHH
HHHH...###..o#F#ooH
HHHH...#R#.......oH
H.M...............H
H.................H
H.................H
H............#####H
H...........s##T##H
Ho............s...H
Hoo.....s...HHHHHHH
HHHHHHHHHHHHHHHHHHH
HHHHHHHHHHHHHHHHHHH
HHHHHHHHHHHHHHHHHHH
`;

export function createMootHall() {
  const rows = HALL.trim().split('\n');
  const width = rows[0]?.length ?? 0;
  const tiles = rows.flatMap((row, y) => {
    if (row.length !== width) throw new Error(`Row ${y} of the hall has a different length`);
    return [...row].map((letter) => {
      const tile = LEGEND[letter];
      if (tile === undefined) throw new Error(`Unknown letter ${letter} in the hall`);
      return tile;
    });
  });
  return new TileMap(width, rows.length, Uint8Array.from(tiles));
}
