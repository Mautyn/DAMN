import type { TileMap } from '@damn/shared';
import { Sprite, type Container, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { createCatLife, PERCHES, type CatState } from './catLife.js';
import { standOn } from './tileLayer.js';
import type { View } from './view.js';

const FPS: Record<CatState['action'], number> = {
  walk: 8,
  jump: 1,
  stretch: 1,
  sit: 1,
  groom: 3,
  lie: 1,
  sleep: 1,
};
/** How much higher than the straight line it jumps, in pixels. */
const LEAP = 8;

/** The cat of the town, among whatever else stands there, sorted by depth. */
export function createCat(
  frames: (name: AnimationName) => Texture[],
  map: TileMap,
  view: View,
  standing: Container,
) {
  const life = createCatLife(map);
  if (!life) return null;
  const sprite = standing.addChild(new Sprite());
  sprite.anchor.set(0.5, 1);

  return {
    update() {
      const now = Date.now() / 1000;
      const { action, foot, perch, up, heading } = life(now);
      const list = frames(`objects/cat/${action}`);
      sprite.texture = list[Math.floor(now * FPS[action]) % list.length] as Texture;
      // It is drawn facing right, and so it always rests.
      const { x: ahead } = view.toScreen(heading);
      sprite.scale.x = ahead < 0 ? -1 : 1;

      const ground = view.place(foot);
      const depth = view.depth(foot);
      const place = perch && PERCHES[perch.tile];
      if (!place) {
        sprite.position.copyFrom(ground);
        sprite.zIndex = depth;
        return;
      }
      const object = standOn(view, perch.tile, perch.x, perch.y);
      const top = { x: object.feet.x + place.x, y: object.feet.y - place.height };
      sprite.position.set(
        ground.x + (top.x - ground.x) * up,
        ground.y + (top.y - ground.y) * up - Math.sin(up * Math.PI) * LEAP,
      );
      // In front of what it is on, but behind whoever stands in front of that.
      sprite.zIndex = up === 1 ? object.depth + 0.005 : Math.max(depth, object.depth + 0.005);
    },
    destroy: () => sprite.destroy(),
  };
}
