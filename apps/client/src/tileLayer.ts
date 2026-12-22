import { Tile, type TileMap, type Vector } from '@damn/shared';
import { Sprite, type Container, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { hash } from './startScene.js';

/** Pixels per tile. */
export const TILE = 16;
/** Tiles drawn past the edge of the screen, because the well is 3 tiles wide and high. */
const MARGIN = 3;

/** Draws the part of the map that is on the screen, so that the size of the map does not matter. */
export function createTileLayer(
  frames: (name: AnimationName) => Texture[],
  map: TileMap,
  ground: Container,
  standing: Container,
) {
  const drawn = new Map<string, Sprite[]>();
  const wells = new Set<Sprite>();
  let lastArea = '';

  const add = (parent: Container, name: AnimationName, variant = 0) => {
    const list = frames(name);
    return parent.addChild(new Sprite(list[variant % list.length]));
  };

  function drawTile(x: number, y: number) {
    const tile = map.at(x, y);
    const noise = hash(x, y);
    const isGrass = (tx: number, ty: number) => {
      const other = map.at(tx, ty);
      return other === Tile.grass || other === Tile.tree;
    };

    const sprites: Sprite[] = [];
    if (isGrass(x, y)) {
      // Bones (the last variant) should be rare.
      sprites.push(add(ground, 'tiles/grass/base', noise % 41 === 0 ? 3 : noise % 3));
    } else {
      sprites.push(add(ground, 'tiles/cobble/base', noise));
      if (isGrass(x, y - 1)) sprites.push(add(ground, 'tiles/grass-edge/edge', 0));
      if (isGrass(x + 1, y)) sprites.push(add(ground, 'tiles/grass-edge/edge', 1));
      if (isGrass(x, y + 1)) sprites.push(add(ground, 'tiles/grass-edge/edge', 2));
      if (isGrass(x - 1, y)) sprites.push(add(ground, 'tiles/grass-edge/edge', 3));
    }
    for (const sprite of sprites) sprite.position.set(x * TILE, y * TILE);

    if (tile === Tile.tree || tile === Tile.well) {
      const object = add(
        standing,
        tile === Tile.tree ? 'objects/dead-tree/idle' : 'objects/well/idle',
      );
      object.anchor.set(0.5, 1);
      object.position.set((x + 0.5) * TILE, (y + 1) * TILE);
      object.zIndex = y + 1;
      if (tile === Tile.well) wells.add(object);
      sprites.push(object);
    }
    return sprites;
  }

  function erase(key: string, sprites: Sprite[]) {
    for (const sprite of sprites) {
      wells.delete(sprite);
      sprite.destroy();
    }
    drawn.delete(key);
  }

  return {
    /** The centre and the size of the screen in tiles, time in seconds. */
    update(centre: Vector, screen: { width: number; height: number }, time: number) {
      const left = Math.floor(centre.x - screen.width / 2) - MARGIN;
      const right = Math.floor(centre.x + screen.width / 2) + MARGIN;
      const top = Math.floor(centre.y - screen.height / 2) - MARGIN;
      const bottom = Math.floor(centre.y + screen.height / 2) + MARGIN;

      const area = [left, right, top, bottom].join();
      if (area !== lastArea) {
        lastArea = area;
        const outside = new Map(drawn);
        for (let y = top; y <= bottom; y++)
          for (let x = left; x <= right; x++) {
            const key = `${x},${y}`;
            if (!outside.delete(key)) drawn.set(key, drawTile(x, y));
          }
        for (const [key, sprites] of outside) erase(key, sprites);
      }

      const water = frames('objects/well/idle');
      for (const well of wells)
        well.texture = water[Math.floor(time * 5) % water.length] as Texture;
    },
    destroy() {
      for (const [key, sprites] of drawn) erase(key, sprites);
    },
  };
}
