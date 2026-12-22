import { Tile, TileMap } from '@damn/shared';

const LEGEND: Record<string, Tile> = {
  '.': Tile.cobble,
  '#': Tile.footprint,
  X: Tile.vaultWall,
  C: Tile.chest,
  W: Tile.well,
  L: Tile.lamp,
};

/**
 * The inside of the vault. Players enter in the centre, between the chest and the well back to
 * town, within reach of neither. A letter is the bottom middle tile of an object. The rest of the
 * space it takes is `#`.
 */
const VAULT = `
XXXXXXXXXXXXXXX
X.............X
X..L..###..L..X
X.....#C#.....X
X.............X
X.............X
X.............X
X.............X
X.............X
X.....###.....X
X.....###.....X
X..L..#W#..L..X
XXXXXXXXXXXXXXX
`;

export function createVault() {
  const rows = VAULT.trim().split('\n');
  const width = rows[0]?.length ?? 0;
  const tiles = rows.flatMap((row, y) => {
    if (row.length !== width) throw new Error(`Row ${y} of the vault has a different length`);
    return [...row].map((letter) => {
      const tile = LEGEND[letter];
      if (tile === undefined) throw new Error(`Unknown letter ${letter} in the vault`);
      return tile;
    });
  });
  return new TileMap(width, rows.length, Uint8Array.from(tiles));
}
