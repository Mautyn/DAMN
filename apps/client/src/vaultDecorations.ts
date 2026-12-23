import { Tile, type TileMap } from '@damn/shared';
import { Container, Sprite, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { hangOnWall } from './tileLayer.js';
import { TILE, type View } from './view.js';

/** In pixels, from the bottom middle of the chest to the top middle of the picture. */
interface Decoration {
  name: AnimationName;
  x: number;
  y: number;
}
const ON_FLOOR: Decoration[] = [
  { name: 'objects/vault-rug/idle', x: 0, y: 16 },
  { name: 'objects/vault-dais/idle', x: 0, y: -26 },
];
const ON_WALL: Decoration[] = [
  { name: 'objects/vault-seal/idle', x: 0, y: -62 },
  { name: 'objects/vault-banner/idle', x: -32, y: -62 },
  { name: 'objects/vault-banner/idle', x: 32, y: -62 },
  { name: 'objects/vault-pilaster/idle', x: -64, y: -65 },
  { name: 'objects/vault-pilaster/idle', x: 64, y: -65 },
];
/** From the bottom of the chest up to the bottom of the wall behind it. The wall is as high. */
const WALL = 32;
const SOUTH = { x: 0, y: 1 };

/**
 * What the vault has besides the objects on its tiles: the rug, the steps beneath the chest and what
 * hangs on the wall behind it. `ground` is beneath everyone and above the walls.
 */
export function createVaultDecorations(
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

  const chest = map.tiles.indexOf(Tile.chest);
  const middle = ((chest % map.width) + 0.5) * TILE;
  const bottom = (Math.floor(chest / map.width) + 1) * TILE;
  if (chest >= 0) {
    for (const { name, x, y } of ON_FLOOR) {
      const sprite = floor.addChild(new Sprite(frames(name)[0]));
      sprite.position.set(middle + x - sprite.width / 2, bottom + y);
    }
    for (const { name, x, y } of ON_WALL) {
      const sprite = root.addChild(new Sprite(frames(name)[0]));
      const left = { x: (middle + x - sprite.width / 2) / TILE, y: (bottom - WALL) / TILE };
      places.push(() => hangOnWall(view, sprite, left, SOUTH, -WALL - y));
    }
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
