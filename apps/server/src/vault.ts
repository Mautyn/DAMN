import { Tile, TileMap } from '@damn/shared';

const LEGEND: Record<string, Tile> = {
  '.': Tile.cobble,
  '#': Tile.footprint,
  X: Tile.vaultWall,
  C: Tile.chest,
  H: Tile.vaultHatch,
  '/': Tile.vaultEdge,
  B: Tile.brazier,
  S: Tile.vaultShelf,
  A: Tile.armourStand,
  G: Tile.goldHeap,
  R: Tile.weaponRack,
  s: Tile.sacks,
  p: Tile.goldPile,
  x: Tile.crate,
  o: Tile.barrel,
};

/**
 * The inside of the vault, a hexagon. Players enter near the centre, between the chest and the
 * hatch back to town, within reach of neither. A letter is the bottom middle tile of an object. The
 * rest of the space it takes is `#`, and `/` is where a slanted wall runs across the floor. The
 * walls, what lies on the floor and what hangs on the walls are not tiles, see
 * `apps/client/src/vaultDecorations.ts`.
 */
const VAULT = `
XXXXXXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXXXXXX
XXXXX/B..###..B/XXXXX
XXXX//...#C#...//XXXX
XXXX/.........../XXXX
XXX/#S#.......#R#/XXX
XX//.............//XX
XX/A.............A/XX
XX/.............../XX
XX//#G#.......ps.//XX
XXX/............./XXX
XXXX/x.........o/XXXX
XXXX//B.......B//XXXX
XXXXX/....H..../XXXXX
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
