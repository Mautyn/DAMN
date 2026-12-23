import { Tile, TileMap } from '@damn/shared';

const LEGEND: Record<string, Tile> = {
  '.': Tile.cobble,
  '#': Tile.footprint,
  X: Tile.vaultWall,
  C: Tile.chest,
  W: Tile.well,
  B: Tile.brazier,
  S: Tile.vaultShelf,
  A: Tile.armourStand,
  G: Tile.goldHeap,
  x: Tile.crate,
  o: Tile.barrel,
};

/**
 * The inside of the vault. Players enter in the centre, between the chest and the well back to
 * town, within reach of neither. A letter is the bottom middle tile of an object. The rest of the
 * space it takes is `#`. The front of the wall behind the chest is two tiles high. The rug and what
 * hangs on that wall are not tiles, see `apps/client/src/vaultDecorations.ts`.
 */
const VAULT = `
XXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXX
X#S#.B.###.B.#S#X
X......#C#......X
XA.............AX
X...............X
X...............X
X#G#.........#G#X
X...............X
Xx.....###.....oX
Xo.....###.....xX
XxB....#W#....BoX
XXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXX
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
