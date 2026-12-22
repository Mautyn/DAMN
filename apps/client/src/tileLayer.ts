import { Tile, type TileMap, type Vector } from '@damn/shared';
import { Sprite, type Container, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { hash } from './startScene.js';

/** Pixels per tile. */
export const TILE = 16;
/** Tiles drawn past the edge of the screen, because the vault is 4 tiles high. */
const MARGIN = 4;

/** What stands on a tile. The bottom middle of the picture is the bottom middle of the tile. */
const OBJECTS: Partial<Record<Tile, { name: AnimationName; fps?: number }>> = {
  [Tile.tree]: { name: 'objects/dead-tree/idle' },
  [Tile.well]: { name: 'objects/well/idle', fps: 5 },
  [Tile.cottage]: { name: 'objects/cottage/idle' },
  [Tile.ruin]: { name: 'objects/ruin/idle' },
  [Tile.vault]: { name: 'objects/vault/idle', fps: 5 },
  [Tile.rankingBoard]: { name: 'objects/ranking-board/idle' },
  [Tile.lamp]: { name: 'objects/lamp-post/idle', fps: 3 },
  [Tile.grave]: { name: 'objects/grave/idle' },
  [Tile.fence]: { name: 'objects/fence/idle' },
};
/** Tiles with grass under whatever stands on them. The others have cobble. */
const ON_GRASS = new Set<Tile>([
  Tile.grass,
  Tile.grassFootprint,
  Tile.tree,
  Tile.cottage,
  Tile.ruin,
  Tile.grave,
  Tile.fence,
]);

/** Draws the part of the map that is on the screen, so that the size of the map does not matter. */
export function createTileLayer(
  frames: (name: AnimationName) => Texture[],
  map: TileMap,
  ground: Container,
  standing: Container,
) {
  const drawn = new Map<string, Sprite[]>();
  const animated = new Map<Sprite, { name: AnimationName; fps: number }>();
  let lastArea = '';

  const add = (parent: Container, name: AnimationName, variant = 0) => {
    const list = frames(name);
    return parent.addChild(new Sprite(list[variant % list.length]));
  };

  /** Deep in the forest only every fourth tree is drawn. All of them would be a tangle. */
  function isLeftOut(x: number, y: number) {
    const isTree = (dx: number, dy: number) => map.at(x + dx, y + dy) === Tile.tree;
    const deep = isTree(0, 0) && isTree(1, 0) && isTree(-1, 0) && isTree(0, 1) && isTree(0, -1);
    // Every other row, shifted so that the trees do not stand in columns.
    return deep && (y % 2 !== 0 || (x + y / 2) % 2 !== 0);
  }

  function drawTile(x: number, y: number) {
    const tile = map.at(x, y);
    const noise = hash(x, y);
    const isGrass = (tx: number, ty: number) => ON_GRASS.has(map.at(tx, ty));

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

    const standsHere = OBJECTS[tile];
    if (standsHere && !isLeftOut(x, y)) {
      const { name, fps } = standsHere;
      const object = add(standing, name);
      object.anchor.set(0.5, 1);
      object.position.set((x + 0.5) * TILE, (y + 1) * TILE);
      object.zIndex = y + 1;
      if (fps) animated.set(object, { name, fps });
      sprites.push(object);
    }
    return sprites;
  }

  function erase(key: string, sprites: Sprite[]) {
    for (const sprite of sprites) {
      animated.delete(sprite);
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

      for (const [sprite, { name, fps }] of animated) {
        const list = frames(name);
        sprite.texture = list[Math.floor(time * fps) % list.length] as Texture;
      }
    },
    destroy() {
      for (const [key, sprites] of drawn) erase(key, sprites);
    },
  };
}
