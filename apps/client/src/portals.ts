import { portalAt, type PortalState, type Vector } from '@damn/shared';
import { Sprite, type Container, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';

const PICTURE: AnimationName = 'objects/portal/idle';
const FPS = 5;

/** The wells that opened near the player. They lie flat, so everyone stands on top of them. */
export function createPortals(frames: (name: AnimationName) => Texture[], ground: Container) {
  let portals: PortalState[] = [];
  let sprites: Sprite[] = [];

  return {
    receive(list: PortalState[]) {
      for (const sprite of sprites) sprite.destroy();
      portals = list;
      sprites = list.map(() => {
        const sprite = ground.addChild(new Sprite(frames(PICTURE)[0]));
        sprite.anchor.set(0.5);
        return sprite;
      });
    },
    /** `snap` turns tiles into pixels, time is in seconds. */
    draw(snap: (tiles: number) => number, time: number) {
      const list = frames(PICTURE);
      portals.forEach(({ x, y }, i) => {
        const sprite = sprites[i] as Sprite;
        sprite.texture = list[Math.floor(time * FPS) % list.length] as Texture;
        sprite.position.set(snap(x), snap(y));
      });
    },
    /** The one the player can enter from here. */
    nearest: (position: Vector) => portalAt(portals, position),
  };
}
