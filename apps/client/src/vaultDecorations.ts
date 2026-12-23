import { Tile, type TileMap } from '@damn/shared';
import { Container, Sprite, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { hangOnWall } from './tileLayer.js';
import { TILE, type View } from './view.js';

/** In pixels, from the bottom middle of the only object of its kind to the top middle of the picture. */
interface OnFloor {
  name: AnimationName;
  by: Tile;
  x: number;
  y: number;
}
const ON_FLOOR: OnFloor[] = [
  { name: 'objects/vault-rug/idle', by: Tile.chest, x: 0, y: 16 },
  { name: 'objects/vault-dais/idle', by: Tile.chest, x: 0, y: -26 },
  { name: 'objects/vault-hide/idle', by: Tile.vaultLadder, x: -46, y: 4 },
  { name: 'objects/vault-coins/idle', by: Tile.goldHeap, x: -44, y: 2 },
  { name: 'objects/vault-coins/idle', by: Tile.goldPile, x: -26, y: -14 },
];
/** On the wall behind the chest: from its middle, and from the bottom of the wall up to the top. */
const ON_WALL: { name: AnimationName; x: number; height: number }[] = [
  { name: 'objects/cobweb/idle', x: -127, height: 31 },
  { name: 'objects/vault-banner/idle', x: -40, height: 30 },
  { name: 'objects/vault-seal/idle', x: 0, height: 30 },
  { name: 'objects/vault-map/idle', x: 40, height: 28 },
  { name: 'objects/vault-shield/idle', x: 78, height: 31 },
];
/** From the bottom of the chest up to the bottom of the wall behind it, in tiles. */
const WALL = 2;
const SOUTH = { x: 0, y: 1 };

/**
 * What the vault has besides the objects on its tiles: what lies on the floor, the steps
 * beneath the chest and what hangs on the wall behind it. `ground` is beneath everyone and above the walls.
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

  /** The bottom middle of the only object of a kind, in tiles. */
  const find = (tile: Tile) => {
    const index = map.tiles.indexOf(tile);
    if (index < 0) return null;
    return { x: (index % map.width) + 0.5, y: Math.floor(index / map.width) + 1 };
  };
  for (const { name, by, x, y } of ON_FLOOR) {
    const object = find(by);
    if (!object) continue;
    const sprite = floor.addChild(new Sprite(frames(name)[0]));
    sprite.position.set(object.x * TILE + x - sprite.width / 2, object.y * TILE + y);
  }
  const chest = find(Tile.chest);
  if (chest)
    for (const { name, x, height } of ON_WALL) {
      const sprite = root.addChild(new Sprite(frames(name)[0]));
      const left = { x: chest.x + (x - sprite.width / 2) / TILE, y: chest.y - WALL };
      places.push(() => hangOnWall(view, sprite, left, SOUTH, height));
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
