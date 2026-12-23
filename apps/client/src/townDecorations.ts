import { Tile, type TileMap } from '@damn/shared';
import { Sprite, type Container, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { createCat } from './cat.js';
import { standOn } from './tileLayer.js';
import { TILE, type View } from './view.js';

/** What hangs between two lamps, by how far the right one is from the left one, in tiles. */
const GARLANDS: { dx: number; dy: number; name: AnimationName; fps?: number; flip?: boolean }[] = [
  { dx: 6, dy: 0, name: 'objects/garland-lights/idle', fps: 1.5 },
  { dx: 6, dy: 1, name: 'objects/garland-pennants/idle' },
  { dx: 6, dy: -1, name: 'objects/garland-pennants/idle', flip: true },
];
/** Pixels from the ground to the hook of a lamp. */
const HOOK = 30;
/** Pixels from the bottom of the well up to the middle of the rings around it. */
const WELL_MIDDLE = 14;

/**
 * What the town has besides the objects on its tiles: rings of stones around the well, garlands
 * between the lamps and the cat. `ground` is beneath everyone and `standing` is sorted by depth.
 */
export function createTownDecorations(
  frames: (name: AnimationName) => Texture[],
  map: TileMap,
  view: View,
  ground: Container,
  standing: Container,
) {
  const sprites: Sprite[] = [];
  /** Called whenever the camera turns. */
  const places: (() => void)[] = [];
  let lastVersion = NaN;
  const animated: { sprite: Sprite; list: Texture[]; fps: number }[] = [];
  const add = (parent: Container, list: Texture[]) => {
    const sprite = parent.addChild(new Sprite(list[0]));
    sprites.push(sprite);
    return sprite;
  };

  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      if (map.at(x, y) === Tile.well) {
        const rings = add(ground, frames('objects/well-rings/idle'));
        rings.anchor.set(0.5);
        places.push(() => {
          const { feet } = standOn(view, Tile.well, x, y);
          rings.position.set(feet.x, feet.y - WELL_MIDDLE);
        });
      }
      if (map.at(x, y) !== Tile.lamp) continue;
      for (const { dx, dy, name, fps, flip } of GARLANDS) {
        if (map.at(x + dx, y + dy) !== Tile.lamp) continue;
        const list = frames(name);
        const garland = add(standing, list);
        // The lamp at the left end of the picture, which is the higher one, and the other.
        const start = { x: x + (flip ? dx : 0), y: y + (flip ? dy : 0) };
        const end = { x: x + (flip ? 0 : dx), y: y + (flip ? 0 : dy) };
        const drop = (end.y - start.y) * TILE;
        places.push(() => {
          const from = standOn(view, Tile.lamp, start.x, start.y);
          const to = standOn(view, Tile.lamp, end.x, end.y);
          // From hook to hook, with its lights and pennants still hanging straight down.
          const length = Math.abs(dx) * TILE;
          const a = (to.feet.x - from.feet.x) / length;
          const b = (to.feet.y - from.feet.y - drop) / length;
          garland.skew.y = Math.atan2(b, a);
          garland.scale.x = Math.hypot(a, b);
          // The hooks are in the middle of the first and the last pixel.
          garland.position.set(from.feet.x + (1 - a) / 2, from.feet.y - HOOK - b / 2);
          // In front of the farther lamp, but behind a stall next to the nearer one, or it would
          // cover the face of the seller.
          garland.zIndex = Math.min(from.depth, to.depth) + 0.01;
        });
        if (fps) animated.push({ sprite: garland, list, fps });
      }
    }

  const cat = createCat(frames, map, view, standing);

  return {
    /** Time in seconds. */
    update(time: number) {
      if (view.version() !== lastVersion) {
        lastVersion = view.version();
        for (const place of places) place();
      }
      for (const { sprite, list, fps } of animated)
        sprite.texture = list[Math.floor(time * fps) % list.length] as Texture;
      cat?.update();
    },
    destroy() {
      for (const sprite of sprites) sprite.destroy();
      cat?.destroy();
    },
  };
}
