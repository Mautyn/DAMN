import { Tile, TileMap } from '@damn/shared';

const LEGEND: Record<string, Tile> = {
  '.': Tile.cobble,
  '#': Tile.footprint,
  X: Tile.vaultWall,
  C: Tile.chest,
  L: Tile.vaultLadder,
  B: Tile.brazier,
  S: Tile.vaultShelf,
  A: Tile.armourStand,
  G: Tile.goldHeap,
  R: Tile.weaponRack,
  D: Tile.vaultDesk,
  s: Tile.sacks,
  p: Tile.goldPile,
  u: Tile.urn,
  x: Tile.crate,
  o: Tile.barrel,
};

/**
 * The inside of the vault, a cellar that nobody built to a plan. Players enter in the centre,
 * between the chest and the ladder back to town, within reach of neither. A letter is the bottom
 * middle tile of an object. The rest of the space it takes is `#`. The front of a wall is two tiles
 * high. What lies on the floor and hangs on the walls are not tiles, see
 * `apps/client/src/vaultDecorations.ts`.
 */
const VAULT = `
XXXXXXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXXXXXX
XX.#S#B..###...uxXXXX
XXA......#C#....oXXXX
XX...............XXXX
XX................L.X
XX.................BX
XX#R#...............X
XXX..............#G#X
XXX.###...........sXX
XXX.#D#..........sXXX
XXXXXX.......pBXXXXXX
XXXXXXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXXXXXX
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
