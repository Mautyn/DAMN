import { potionOf, type DropState, type Vector } from '@damn/shared';
import { Sprite, type Container, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { bagsOf, type Bag } from './bags.js';

/** How close a bag has to be to look inside, in tiles. */
const REACH = 1.5;

/** The bags of items and the potions on the ground that belong to the player. */
export function createDrops(frames: (name: AnimationName) => Texture[], standing: Container) {
  let bags: Bag[] = [];
  let sprites: { at: Vector; sprite: Sprite }[] = [];

  const add = (name: AnimationName, at: Vector) => {
    const sprite = standing.addChild(new Sprite(frames(name)[0]));
    sprite.anchor.set(0.5, 1);
    // Characters on the same spot stand in front of it.
    sprite.zIndex = at.y - 0.01;
    return { at, sprite };
  };

  return {
    receive(list: DropState[]) {
      for (const { sprite } of sprites) sprite.destroy();
      bags = bagsOf(list);
      sprites = bags.map(({ at, rarity }) => add(`objects/loot/${rarity}`, at));
      for (const { x, y, item } of list) {
        const potion = potionOf(item);
        if (potion) sprites.push(add(`objects/potions/${potion.restores}`, { x, y }));
      }
    },
    /** `snap` turns tiles into pixels. */
    draw(snap: (tiles: number) => number) {
      for (const { at, sprite } of sprites) sprite.position.set(snap(at.x), snap(at.y));
    },
    /** The nearest bag within reach. It stays the same object until something changes. */
    nearest({ x, y }: Vector) {
      const distance = ({ at }: Bag) => Math.hypot(at.x - x, at.y - y);
      return bags
        .filter((bag) => distance(bag) <= REACH)
        .reduce<Bag | null>(
          (best, bag) => (best && distance(best) <= distance(bag) ? best : bag),
          null,
        );
    },
  };
}
