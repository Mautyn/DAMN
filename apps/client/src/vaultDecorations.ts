import { Tile, type TileMap, type Vector } from '@damn/shared';
import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { hash } from './hash.js';
import { hangOnWall } from './tileLayer.js';
import { TILE, type View } from './view.js';

/** In pixels, from the bottom middle of the chest to the top middle of the picture. */
const ON_FLOOR: { name: AnimationName; x: number; y: number }[] = [
  { name: 'objects/vault-rug/idle', x: 0, y: 16 },
  { name: 'objects/vault-dais/idle', x: 0, y: -26 },
];
/** On the wall behind the chest: from its middle, and from the bottom of the wall up to the top. */
const ON_WALL: { name: AnimationName; x: number; height: number }[] = [
  { name: 'objects/vault-seal/idle', x: 0, height: 30 },
  { name: 'objects/vault-banner/idle', x: -32, height: 30 },
  { name: 'objects/vault-banner/idle', x: 32, height: 30 },
];
/**
 * The corners of the room clockwise from the north-west one, in tiles from the bottom middle of the
 * chest. `apps/server/src/vault.ts` has the tiles that nobody can walk on along its walls.
 */
const CORNERS: Vector[] = [
  { x: -4.5, y: -2 },
  { x: 4.5, y: -2 },
  { x: 8.5, y: 4 },
  { x: 4.5, y: 10 },
  { x: -4.5, y: 10 },
  { x: -8.5, y: 4 },
];
/** The front of a wall, from the bottom up. Each picture is a tile high. */
const FRONT: AnimationName[] = ['tiles/vault-wall/front', 'tiles/vault-wall/upper'];
/** The outline colour of the palette, like the top of the walls. */
const DARK = '#08070c';
/** How far the darkness behind the walls reaches from the chest, in tiles. */
const BEHIND = 14;
const SOUTH = { x: 0, y: 1 };

/**
 * What the vault has besides the objects on its tiles: its six walls, the rug, the steps beneath the
 * chest and what hangs on the wall behind it. `ground` is beneath everyone and above the walls.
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
  // Each is apart, because what hangs on a wall is sorted by how near it is.
  const walls = root.addChild(new Container());
  const pictures = root.addChild(new Container());
  /** Called whenever the camera turns. */
  const places: (() => void)[] = [];
  let lastVersion = NaN;

  const index = map.tiles.indexOf(Tile.chest);
  const chest = { x: (index % map.width) + 0.5, y: Math.floor(index / map.width) + 1 };
  const corners = CORNERS.map(({ x, y }) => ({ x: chest.x + x, y: chest.y + y }));

  // Hides the floor behind the slanted walls.
  floor
    .addChild(new Graphics())
    .rect(
      (chest.x - BEHIND) * TILE,
      (chest.y - BEHIND) * TILE,
      2 * BEHIND * TILE,
      2 * BEHIND * TILE,
    )
    .fill(DARK)
    .poly(corners.map(({ x, y }) => ({ x: x * TILE, y: y * TILE })))
    .cut();
  for (const { name, x, y } of ON_FLOOR) {
    const sprite = floor.addChild(new Sprite(frames(name)[0]));
    sprite.position.set(chest.x * TILE + x - sprite.width / 2, chest.y * TILE + y);
  }

  const hang = (sprite: Sprite, left: Vector, side: Vector, height: number) =>
    places.push(() => hangOnWall(view, sprite, left, side, height));
  corners.forEach((from, i) => {
    const to = corners[(i + 1) % corners.length] as Vector;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const along = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
    // As many tiles as fit, stretched a little to reach the corner.
    const count = Math.round(length);
    const step = length / count;
    for (let n = 0; n < count; n++)
      FRONT.forEach((name, level) => {
        const list = frames(name);
        const left = { x: from.x + along.x * step * n, y: from.y + along.y * step * n };
        const sprite = walls.addChild(new Sprite(list[hash(i * 16 + n, level) % list.length]));
        sprite.scale.x = step;
        hang(sprite, left, { x: -along.y, y: along.x }, (level + 1) * TILE);
      });
  });
  const wall = chest.y + (CORNERS[0]?.y ?? 0);
  for (const { name, x, height } of ON_WALL) {
    const sprite = pictures.addChild(new Sprite(frames(name)[0]));
    hang(sprite, { x: chest.x + (x - sprite.width / 2) / TILE, y: wall }, SOUTH, height);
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
