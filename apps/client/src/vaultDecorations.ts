import { Tile, type TileMap } from '@damn/shared';
import { Sprite, type Container, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { TILE } from './tileLayer.js';

/**
 * In pixels, from the bottom middle of the chest to the top middle of the picture. The front of the
 * wall reaches from 64 to 32 above the bottom of the chest.
 */
const AROUND_CHEST: { name: AnimationName; x: number; y: number }[] = [
  { name: 'objects/vault-rug/idle', x: 0, y: 16 },
  { name: 'objects/vault-dais/idle', x: 0, y: -26 },
  { name: 'objects/vault-seal/idle', x: 0, y: -62 },
  { name: 'objects/vault-banner/idle', x: -32, y: -62 },
  { name: 'objects/vault-banner/idle', x: 32, y: -62 },
  { name: 'objects/vault-pilaster/idle', x: -64, y: -65 },
  { name: 'objects/vault-pilaster/idle', x: 64, y: -65 },
];

/**
 * What the vault has besides the objects on its tiles: the rug, the steps beneath the chest and what
 * hangs on the wall behind it. `ground` is beneath everyone.
 */
export function createVaultDecorations(
  frames: (name: AnimationName) => Texture[],
  map: TileMap,
  ground: Container,
) {
  const sprites: Sprite[] = [];
  const chest = map.tiles.indexOf(Tile.chest);
  const middle = ((chest % map.width) + 0.5) * TILE;
  const bottom = (Math.floor(chest / map.width) + 1) * TILE;
  for (const { name, x, y } of chest < 0 ? [] : AROUND_CHEST) {
    const sprite = ground.addChild(new Sprite(frames(name)[0]));
    sprite.position.set(middle + x - sprite.width / 2, bottom + y);
    sprites.push(sprite);
  }
  return {
    destroy() {
      for (const sprite of sprites) sprite.destroy();
    },
  };
}
