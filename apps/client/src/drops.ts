import { ITEMS, type DropState, type Item, type Vector } from '@damn/shared';
import { Sprite, type Container, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';

/** How close an item has to be to pick it up, in tiles. */
const REACH = 1.5;

/** The items on the ground that belong to the player. */
export function createDrops(frames: (name: AnimationName) => Texture[], standing: Container) {
  let drops: { id: number; item: Item; at: Vector; sprite: Sprite }[] = [];

  return {
    receive(list: DropState[]) {
      for (const { sprite } of drops) sprite.destroy();
      drops = list.flatMap(({ id, x, y, item: itemId }) => {
        const item = ITEMS.get(itemId);
        if (!item) return [];
        const name = item.rarity === 'basic' ? 'objects/loot/basic' : 'objects/loot/rare';
        const sprite = standing.addChild(new Sprite(frames(name)[0]));
        sprite.anchor.set(0.5, 1);
        // Characters on the same spot stand in front of it.
        sprite.zIndex = y - 0.01;
        return [{ id, item, at: { x, y }, sprite }];
      });
    },
    /** `snap` turns tiles into pixels. */
    draw(snap: (tiles: number) => number) {
      for (const { at, sprite } of drops) sprite.position.set(snap(at.x), snap(at.y));
    },
    /** The nearest item that can be picked up from here. */
    nearest({ x, y }: Vector) {
      const distance = ({ at }: (typeof drops)[0]) => Math.hypot(at.x - x, at.y - y);
      return drops
        .filter((drop) => distance(drop) <= REACH)
        .reduce<(typeof drops)[0] | null>(
          (best, drop) => (best && distance(best) <= distance(drop) ? best : drop),
          null,
        );
    },
  };
}
