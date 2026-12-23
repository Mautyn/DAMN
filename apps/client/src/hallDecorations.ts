import { Tile, type TileMap } from '@damn/shared';
import { Container, Sprite, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { hangOnWall } from './tileLayer.js';
import { TILE, type View } from './view.js';

/** In tiles, from the middle of the bottom edge of the tile it belongs to. */
interface Decoration {
  name: AnimationName;
  by: Tile;
  x: number;
  y: number;
}
/** The middle of the picture is there. */
const ON_FLOOR: Decoration[] = [
  { name: 'objects/hall-mat/idle', by: Tile.doormat, x: 0, y: -0.5 },
  { name: 'objects/bear-hide/idle', by: Tile.reeve, x: -3, y: 4 },
];
/** The bottom middle of the picture is on the wall, `up` art pixels above that point. */
const ON_WALL: (Decoration & { up: number })[] = [
  { name: 'objects/hall-door/idle', by: Tile.doormat, x: 0, y: -1, up: 0 },
  { name: 'objects/hall-board/idle', by: Tile.reeve, x: -2.5, y: -2, up: 9 },
  { name: 'objects/hall-antlers/idle', by: Tile.reeve, x: 0, y: -2, up: 14 },
  { name: 'objects/hall-shields/idle', by: Tile.reeve, x: 2.5, y: -2, up: 10 },
];
const SOUTH = { x: 0, y: 1 };

/**
 * What the Moot Hall has besides the objects on its tiles: the door, the mat in front of it, a hide
 * on the floor and what hangs on the wall. `ground` is beneath everyone and above the walls.
 */
export function createHallDecorations(
  frames: (name: AnimationName) => Texture[],
  map: TileMap,
  view: View,
  ground: Container,
) {
  const root = ground.addChild(new Container());
  /** Turns as a whole. */
  const floor = root.addChild(new Container());
  /** Called whenever the camera turns. */
  const places: (() => void)[] = [];
  let lastVersion = NaN;

  const placeOf = ({ by, x, y }: Decoration) => {
    const at = map.tiles.indexOf(by);
    return at < 0 ? null : { x: (at % map.width) + 0.5 + x, y: Math.floor(at / map.width) + 1 + y };
  };
  for (const decoration of ON_FLOOR) {
    const place = placeOf(decoration);
    if (!place) continue;
    const sprite = floor.addChild(new Sprite(frames(decoration.name)[0]));
    sprite.anchor.set(0.5);
    sprite.position.set(place.x * TILE, place.y * TILE);
  }
  for (const decoration of ON_WALL) {
    const place = placeOf(decoration);
    if (!place) continue;
    const sprite = root.addChild(new Sprite(frames(decoration.name)[0]));
    const left = { x: place.x - sprite.width / TILE / 2, y: place.y };
    places.push(() => hangOnWall(view, sprite, left, SOUTH, decoration.up + sprite.height));
  }

  return {
    update() {
      if (view.version() === lastVersion) return;
      lastVersion = view.version();
      floor.position.copyFrom(view.origin());
      floor.rotation = view.angle();
      for (const place of places) place();
    },
    destroy() {
      root.destroy({ children: true });
    },
  };
}
