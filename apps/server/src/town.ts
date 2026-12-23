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
  ';': Tile.path,
  '~': Tile.pond,
  _: Tile.planks,
  Q: Tile.tallCottage,
  N: Tile.longCottage,
  J: Tile.hut,
  Z: Tile.windmill,
  r: Tile.hearthRuin,
  E: Tile.birch,
  U: Tile.oak,
  D: Tile.pine,
  u: Tile.bush,
  q: Tile.boulder,
  l: Tile.fallenLog,
  a: Tile.haystack,
  k: Tile.woodpile,
  d: Tile.idol,
  e: Tile.beehives,
  j: Tile.laundry,
  G: Tile.garden,
  v: Tile.scarecrow,
  z: Tile.trough,
  m: Tile.boat,
};

/**
 * Wellrim. Players enter in the centre, in front of the Great Well, with the market around them.
 * What stands around the well is balanced and the rest is scattered. The empty place
 * at its eastern end, 7 × 5 tiles above the cobble, is kept for another building.
 * A letter is the bottom middle tile of an object. The rest of the space it takes is `#` on cobble
 * and `,` on grass. The client hangs garlands between lamps by how far apart they stand, see
 * `apps/client/src/townDecorations.ts`.
 */
const TOWN = `
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT,,,T,,,TTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTT,,,TTTTTTTTT,,,,,,TTT,,,T,,,TTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTT,,,TTTTTTTTT,,,,,,T,,,D,,,DTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTT,,,TTTTTETTTTTTTTTTTDTTDTT,,,T,,,,,,TTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTT,,,TTTTTTTTTTTTTTTT,,,TT.TTD...E.,,,TTTTTTTTT
TTTTTTTTTTTTTTTT,,,TTTTEw......,,,TTT,,,T,,,....q..u...uDTTTTTTTTTT
TTTTTTTTTTTT,,,T,,,TTTT...q.,,,,,,,,,,,,u.D.....u...ww..,,,TTTTTTTT
TTTTTTTTTTTT,,,TTET,,,T.....,,,.E.,,,.D................q,,,TTTTTTTT
TTTTTTTTTTTTTUTTTT.,,,..q...,C,.w..D....,,,,,,,....u.....D,,,TTTTTT
TTTTTT,,,T,,,TT...u.Y........;;........w,,,,,,,q.....,,,,,,,,TTTTTT
TTTTTT,,,T,,,.....q,e,.......;......T...,,,,,,,......,,,,,.E..TTTTT
TTTTTTwD..,C,..,,,...........;;.T.,l,...,,,,,,,.w....,,,,,..uqTTTTT
TTTTTq....;;;..,,,qu.........;;.u.u.....,,,I,,,...;;;,,,,,.,,,TTTTT
TTTTT,,,ff.;;w.,,,.....,j,.u..;..w.......::::;;;;;;;;,,Z,,.,,,TTTTT
TTTTT,,,..w.;..,Q,............;;.........::::;;;i;;;;;;;;.wuD.TTTTT
TTTTTuU..T.;;;..w;.,,,,,,,....;;;.....d.::::..,,,..,,,;;.,,,,,,TTTT
TTTT.....u.;;;..;;.,,,,,,,....;;.....w.::::...,,,..,a,...,G,,,,TTTT
TTTT..,,,....;;;;;;,,,,,,,.::b::::w.wb::::::::.E.,,,....ff.TTDTTTTT
TTTT.w,,,Tq.L..;;;;,,,,,,,::::::###::::::::::L::.,,,......TTTTTTTTT
TTTT.u.D........;;;,,,V,,,::::::###::::::###:::::.U.......TTTTTTTTT
TTTT.q...w........;;::::::::::::#W#::::::#B#::::::........uTTTTTTTT
TTTTTT.,,,.......L.;;;:::::::::::::::::::::::::::::.........uTTTTTT
TTTT,,,,,,.........w.:::::::::L:::::L::::::::::::::.........,,,TTTT
TTTT,,,,R,;.,,,,,....:::::::::::::::::::::L:::b::::.........,,,TTTT
TTTT.D...;;.,,,,,w...::::::::::::::::::::::::::::::::::::::..DTTTTT
TTT.,,,..;;.,,,,,s..:::###::::::::::::::::###::::L::::::,,,.,,,TTTT
TTT.,,,..;;;,,S,,.:::::###::::::::::::::::###.o.::::.:::,,,.,,,TTTT
TTT..D..,,,;;;...:::x::#F#:#=#::::::::L:::#M#....::....;,R,..ETTTTT
TTTT,,,.,K,.;;;..::::xL:::::::::::::::::::::::ow...w.....;;;TTTTTTT
TTTT,,,...,z,;;;;;::::::::::::c::::::::::::......,,,.w.....TTTTTTTT
TTTTTET......;;;;;.;::::::###:::::::::###:.......,,,......TTTTTTTTT
TTTT,,,T......;;;...;;::::###:::::::::###:.......,,,...u..,,,TTTTTT
TTTT,,,Tu..........;;;....#H#.::::::::#A#:;......,Q,.,k,..,,,TTTTTT
TTTTTDT..u...q....;;....x::::::::L::::::::;;;;,j,.........uDTTTTTTT
TTTTTT,,,.........;;;........:::::P:::::.;o;;;;;;..w;..w.qqTTTTTTTT
TTTTTT,,,....u...L;;;....u.,,,:::::::::.....;;;;;;;;;;;.w.qTTTTTTTT
TTTTTTTU..........;;;......,,,.....;;;..T....;;...;;.;;,,,TTTTTTTTT
TTTTTTT,,,..wT...;;.,,,....TYu.....;;;.uuu..,,,.L..w.;;,,,.,,,TTTTT
TTTTTTT,,,..~~~~~~;.,,,...T.u......;;;..,,,.,,,.ff....;,r,u,,,TTTTT
TTTTTTTTD..~~~~~_~~~,J,..TT.u...L..;;;..,K,..E.g........q..TUTTTTTT
TTTTTTTTT~~~~~~~_~~~.w...TT.....w.;;;;;;;;......wg.........,,,TTTTT
TTTTTTTT~~~~~~~~_~~~~....TT,e,...;;;.;..;;;...f...qg.gw.uuw,,,TTTTT
TTTTTTTT~~~~~~~~_~~~~uu..TTT.vf,,,,,.....;;...f......wqgu.TTDTTTTTT
TTTTTTTTT~~~~~~~~~~~~,m,TTTT,,,,,,,,..,,,.,l,TTTTTg.....,,,TTTTTTTT
TTTTTTTTTT~~~~~~~~~~~.uTTTTT,G,,,,,,.f,a,..u.TTTTTTTTTTT,,,TTTTTTTT
TTTTTTTTTT~~~~~~~~~~~TTTTTTTT..,,N,,.f.q....TTTTTTTTTTTTTDTTTTTTTTT
TTTTTTTTTTTTTTT~~~~TTTTTTTTTTT......w..qT..TTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT........u.TTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT..TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT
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
