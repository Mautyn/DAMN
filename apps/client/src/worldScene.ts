import type { EntityState } from '@damn/shared';
import { Container, Sprite, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import type { WorldMessage } from './connection.js';

const TILE = 16;
const MIN_WIDTH = 320;
const MIN_HEIGHT = 200;

type Facing = 'up' | 'down' | 'side';
interface Actor {
  sprite: Sprite;
  state: EntityState;
  facing: Facing;
  walking: boolean;
}

/**
 * Players on a plain meadow, drawn exactly where the last snapshot put them.
 * The tile map, prediction and interpolation come with issue #6.
 */
export function createWorldScene(frames: (name: AnimationName) => Texture[]) {
  const root = new Container();
  root.visible = false;
  const camera = root.addChild(new Container());
  const ground = camera.addChild(new Container());
  const actorLayer = camera.addChild(new Container({ sortableChildren: true }));
  const actors = new Map<number, Actor>();
  let self = 0;

  function enter(id: number, width: number, height: number) {
    self = id;
    show([]);
    ground.removeChildren().forEach((child) => child.destroy());
    const grass = frames('tiles/grass/base');
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const sprite = ground.addChild(new Sprite(grass[(x * x + 3 * y * y + x * y) % 3]));
        sprite.position.set(x * TILE, y * TILE);
      }
    root.visible = true;
  }

  function show(entities: EntityState[]) {
    const missing = new Set(actors.keys());
    for (const state of entities) {
      missing.delete(state.id);
      const actor = actors.get(state.id);
      if (actor) {
        const dx = state.x - actor.state.x;
        const dy = state.y - actor.state.y;
        actor.walking = dx !== 0 || dy !== 0;
        if (dx !== 0) actor.sprite.scale.x = Math.sign(dx);
        if (actor.walking) actor.facing = dx !== 0 ? 'side' : dy < 0 ? 'up' : 'down';
        actor.state = state;
      } else {
        const sprite = actorLayer.addChild(new Sprite());
        sprite.anchor.set(0.5, 1);
        actors.set(state.id, { sprite, state, facing: 'down', walking: false });
      }
    }
    for (const id of missing) {
      actors.get(id)?.sprite.destroy();
      actors.delete(id);
    }
  }

  return {
    root,
    receive(message: WorldMessage) {
      if (message.t === 'entered') enter(message.self, message.width, message.height);
      else show(message.entities);
    },
    resize(width: number, height: number) {
      // Integer scaling only, otherwise pixels would differ in size.
      const scale = Math.max(1, Math.floor(Math.min(width / MIN_WIDTH, height / MIN_HEIGHT)));
      root.scale.set(scale);
      root.position.set(Math.floor(width / 2), Math.floor(height / 2));
    },
    /** Time in seconds. */
    update(time: number) {
      for (const { sprite, state, facing, walking } of actors.values()) {
        const list = frames(`characters/welldigger/${walking ? 'walk' : 'idle'}-${facing}`);
        sprite.texture = list[Math.floor(time * (walking ? 8 : 2)) % list.length] as Texture;
        sprite.position.set(Math.round(state.x * TILE), Math.round(state.y * TILE));
        sprite.zIndex = sprite.y;
      }
      const target = actors.get(self)?.sprite;
      if (target) camera.position.set(-target.x, -target.y);
    },
  };
}
