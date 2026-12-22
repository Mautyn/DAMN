import { Tile, TileMap } from '@damn/shared';

const LEGEND: Record<string, Tile> = {
  '.': Tile.grass,
  ':': Tile.cobble,
  '#': Tile.footprint,
  ',': Tile.grassFootprint,
  T: Tile.tree,
  W: Tile.well,
  V: Tile.vault,
  B: Tile.rankingBoard,
  C: Tile.cottage,
  R: Tile.ruin,
  L: Tile.lamp,
  g: Tile.grave,
  f: Tile.fence,
};

/**
 * Wellrim. Players enter in the centre, in front of the Great Well, the vault and the ranking
 * board. A letter is the bottom middle tile of an object. The rest of the space it takes is `#` on
 * cobble and `,` on grass.
 */
const TOWN = `
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTT.TT....T.TTTT....TT....T...T.T...T.....TTTT
TTTT...........T......................T......TTTT
TTTT........................................TTTTT
TTTTT..T....T....................T...........TTTT
TTTTT..............,,,......................TTTTT
TTTT...............,,,........,,,.......g....TTTT
TTTT....,,,........,C,........,,,...ff.....g.TTTT
TTTTT...,,,........:::........,R,...g..g......TTT
TTTTT...,R,...:::::::::::::::::::::..........TTTT
TTTT..........:#####::::::::::::::::..g..g...TTTT
TTTTT.........:#####:::###::::::::::.........TTTT
TTTT...T......:#####:::###::::###:::ff....g.TTTTT
TTTT..........:##V##:::#W#::::#B#:L:.........TTTT
TTTTT.........:::::::::::::::::::::.........TTTTT
TTTTT...,,,...:::::::L:::::L:::::::...,,,....TTTT
TTTT....,,,...:::::::::::::::::::::...,,,...TTTTT
TTTTT...,C,..L:::::::::::::::::::::L..,C,...TTTTT
TTTT....:::::::::::::::::::::::::::::::::...TTTTT
TTTT....:::::::::::::::::::::::::::::::::....TTTT
TTTT..........:::::::::::::::::::::..........TTTT
TTTT..........::::::L:::::::L::::::.........TTTTT
TTTTT.........:L:::::::::::::::::L:......T...TTTT
TTTT..........:::::::::::::::::::::..........TTTT
TTTT...T...............:::...................TTTT
TTTT...................:::.............,,,..TTTTT
TTTTT.....,,,.....,,,..:::..,,,........,,,...TTTT
TTTTT.....,,,.....,,,.L:::L.,,,........,R,...TTTT
TTTT......,R,..ff.,C,..:::..,C,..ff.........TTTTT
TTTTT.............:::::::::::::.............TTTTT
TTTTT.T...........:::::::::::::......T.......TTTT
TTTT.......T.................................TTTT
TTTTT..TTTT.TT.T.T.....T.T.T...TTTTT.TT......TTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
`;

export function createTown() {
  const rows = TOWN.trim().split('\n');
  const width = rows[0]?.length ?? 0;
  const tiles = rows.flatMap((row, y) => {
    if (row.length !== width) throw new Error(`Row ${y} of the town has a different length`);
    return [...row].map((letter) => {
      const tile = LEGEND[letter];
      if (tile === undefined) throw new Error(`Unknown letter ${letter} in the town`);
      return tile;
    });
  });
  return new TileMap(width, rows.length, Uint8Array.from(tiles));
}
