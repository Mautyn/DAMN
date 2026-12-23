import { Tile, type TileMap, type Vector } from '@damn/shared';

/** Only for bots: where the floor of an arena hurts. */

/** Tiles that hurt, or soon will. */
const DANGER = new Set<Tile>([
  Tile.flood,
  Tile.rising,
  Tile.lane,
  Tile.waking,
  Tile.embers,
  Tile.fire,
  Tile.sprouts,
  Tile.brambles,
  Tile.curse,
]);

/** How far a player has to walk to a safe tile, in tiles, or 0 on one. */
export function tilesToSafety(map: TileMap, { x, y }: Vector) {
  const column = Math.floor(x);
  const row = Math.floor(y - 0.2);
  for (let away = 0; away < 12; away++)
    for (const [dx, dy] of [
      [away, 0],
      [-away, 0],
      [0, away],
      [0, -away],
    ] as const) {
      const isFloor = !map.isSolid(column + dx, row + dy);
      if (isFloor && !DANGER.has(map.at(column + dx, row + dy))) return away;
    }
  return 12;
}
