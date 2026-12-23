import { portalAt, type PortalState, type Vector } from '@damn/shared';
import { Sprite, type Container, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import type { View } from './view.js';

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
    /** Time in seconds. */
    draw(view: View, time: number) {
      const list = frames(PICTURE);
      portals.forEach((portal, i) => {
        const sprite = sprites[i] as Sprite;
        sprite.texture = list[Math.floor(time * FPS) % list.length] as Texture;
        sprite.position.copyFrom(view.place(portal));
      });
    },
    /** The one the player can enter from here. */
    nearest: (position: Vector) => portalAt(portals, position),
  };
}
