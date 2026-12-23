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
  I: Tile.inn,
  i: Tile.innSign,
  S: Tile.smithy,
  s: Tile.smithySign,
  F: Tile.stallFood,
  M: Tile.stallMagic,
  H: Tile.stallCloth,
  A: Tile.stallFruit,
  Y: Tile.linden,
  '=': Tile.flowerbed,
  b: Tile.bench,
  K: Tile.cart,
  x: Tile.crate,
  o: Tile.barrel,
  P: Tile.signpost,
  w: Tile.flowers,
  c: Tile.cat,
  O: Tile.mootHall,
};

/**
 * Wellrim. Players enter in the centre, in front of the Great Well, the vault and the ranking
 * board, with the market around them. A letter is the bottom middle tile of an object. The rest of
 * the space it takes is `#` on cobble and `,` on grass. The client hangs garlands between lamps by
 * how far apart they stand, see `apps/client/src/townDecorations.ts`.
 */
const TOWN = `
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTT.TT....T.TTTT....TT....T...T.T...T.....TTTT
TTTT...........T......................T......TTTT
TTTT........................................TTTTT
TTTTT..T...,,,,,,,...........,,,,,,,.........TTTT
TTTTT.w....,,,,,,,.,,,.......,,,,,,,.w......TTTTT
TTTT.......,,,,,,,.,,,.......,,,,,,,....g....TTTT
TTTT....,,,,,,,,,,.,C,..w....,,,,,,,.......g.TTTT
TTTTT...,,,,,,O,,,.:::.....w.,,,I,,,i..g......TTT
TTTTT...,R,...:::::::::::::::::::::.,,,......TTTT
TTTT.,,,.w.,,,:#####:b:::::b::::::::,,,..g...TTTT
TTTTT,,,...,,,:#####:::###::::::::::.Y.......TTTT
TTTT..YT....Y.:#####:::###::::###:::ff.w..g.TTTTT
TTTT.......w..:##V##:::#W#::::#B#:L:.........TTTT
TTTTT..,,,,,..:::::::::::::::::::::.w.....w.TTTTT
TTTTT..,,,,,..:::::::L:::::L:::::::...,,,....TTTT
TTTT...,,,,,..::####=#:::::#=####::...,,,...TTTTT
TTTTT.s,,S,,.L:x###:::::::::::###::L..,C,...TTTTT
TTTT....:::::::x#F#:::::::::::#M#o:::::::...TTTTT
TTTT....:::::::::::::::::::::c:::::::::::,,,.TTTT
TTTT........w.::###:::::::::::###::..,,,.,,,.TTTT
TTTT.......,,,::###::L:::::L::###::..,K,..Y.TTTTT
TTTTT..w...,,,oL#A#:::::::::::#H#Lx......T...TTTT
TTTT........Y.:::::::::::::::::::::,,,w....w.TTTT
TTTT...T...............:::.........,,,.......TTTT
TTTT..........,,,...w.P:::..w...,,,.Y..,,,..TTTTT
TTTTT.....,,,.,,,.,,,..:::..,,,.,,,....,,,...TTTT
TTTTT.....,,,..Y..,,,.L:::L.,,,..Y.....,R,...TTTT
TTTT......,R,..ffw,C,..:::..,C,..ff.........TTTTT
TTTTT.............:::::::::::::.............TTTTT
TTTTT.T.........w.:::::::::::::......T.......TTTT
TTTT.......T..............w..................TTTT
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
