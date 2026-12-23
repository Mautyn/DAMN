import {
  carriableOf,
  potionOf,
  type Carriable,
  type DropState,
  type Potion,
  type Vector,
} from '@damn/shared';
import { Sprite, type Container, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';

/** How close an item has to be to pick it up, in tiles. */
const REACH = 1.5;

interface Drop {
  id: number;
  item: Carriable | Potion;
  at: Vector;
  sprite: Sprite;
}
/** Potions are picked up by walking over them, so only items and elixirs wait for a key. */
const isItem = (drop: Drop): drop is Drop & { item: Carriable } => drop.item.kind !== 'potion';

const pictureOf = (item: Carriable | Potion): AnimationName => {
  if (item.kind === 'potion') return `objects/potions/${item.restores}`;
  if (item.kind === 'elixir') return `objects/elixirs/${item.stat}`;
  return `objects/loot/${item.rarity}`;
};

/** The items, elixirs and potions on the ground that belong to the player. */
export function createDrops(frames: (name: AnimationName) => Texture[], standing: Container) {
  let drops: Drop[] = [];

  return {
    receive(list: DropState[]) {
      for (const { sprite } of drops) sprite.destroy();
      drops = list.flatMap(({ id, x, y, item: itemId }) => {
        const item = carriableOf(itemId) ?? potionOf(itemId);
        if (!item) return [];
        const sprite = standing.addChild(new Sprite(frames(pictureOf(item))[0]));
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
      const distance = ({ at }: Drop) => Math.hypot(at.x - x, at.y - y);
      return drops
        .filter(isItem)
        .filter((drop) => distance(drop) <= REACH)
        .reduce<(Drop & { item: Carriable }) | null>(
          (best, drop) => (best && distance(best) <= distance(drop) ? best : drop),
          null,
        );
    },
  };
}
