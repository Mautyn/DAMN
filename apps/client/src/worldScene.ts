import { TileMap, type EntityState, type Snapshot, type Vector } from '@damn/shared';
import { Container, Sprite, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import type { WorldMessage } from './connection.js';
import { createInterpolation } from './interpolation.js';
import { createPrediction } from './prediction.js';
import { createTileLayer, TILE } from './tileLayer.js';

const MIN_WIDTH = 320;
const MIN_HEIGHT = 200;

type Facing = 'up' | 'down' | 'side';
interface Actor {
  sprite: Sprite;
  facing: Facing;
}

/** The map with everyone on it. The camera follows the player's own character. */
export function createWorldScene(frames: (name: AnimationName) => Texture[]) {
  const root = new Container();
  root.visible = false;
  const camera = root.addChild(new Container());
  const ground = camera.addChild(new Container());
  /** Whatever stands on the ground, sorted so that nearer things cover farther ones. */
  const standing = camera.addChild(new Container({ sortableChildren: true }));
  const actors = new Map<number, Actor>();

  let self = 0;
  let map = new TileMap(0, 0);
  let tiles = createTileLayer(frames, map, ground, standing);
  let interpolation = createInterpolation();
  /** Starts with the first snapshot, which says where the player is. */
  let prediction: ReturnType<typeof createPrediction> | null = null;
  let scale = 1;
  let screen = { width: 0, height: 0 };
  let lastTime = 0;

  function enter(message: Extract<WorldMessage, { t: 'entered' }>) {
    self = message.self;
    map = new TileMap(message.width, message.height, message.tiles);
    tiles.destroy();
    tiles = createTileLayer(frames, map, ground, standing);
    interpolation = createInterpolation();
    prediction = null;
    root.visible = true;
  }

  function receive(snapshot: Snapshot) {
    interpolation.receive(snapshot);
    if (prediction) prediction.receive(snapshot);
    else prediction = createPrediction(map, snapshot);
  }

  /** To whole screen pixels, so that nothing shakes while the camera moves. */
  const snap = (tiles: number) => Math.round(tiles * TILE * scale) / scale;

  function draw({ id, x, y }: EntityState, dx: number, dy: number, time: number) {
    let actor = actors.get(id);
    if (!actor) {
      actor = { sprite: standing.addChild(new Sprite()), facing: 'down' };
      actor.sprite.anchor.set(0.5, 1);
      actors.set(id, actor);
    }
    const walking = dx !== 0 || dy !== 0;
    const { sprite } = actor;
    if (walking) actor.facing = dx !== 0 ? 'side' : dy < 0 ? 'up' : 'down';
    if (dx !== 0) sprite.scale.x = Math.sign(dx);
    const list = frames(`characters/welldigger/${walking ? 'walk' : 'idle'}-${actor.facing}`);
    sprite.texture = list[Math.floor(time * (walking ? 8 : 2)) % list.length] as Texture;
    sprite.position.set(snap(x), snap(y));
    sprite.zIndex = y;
  }

  return {
    root,
    receive(message: WorldMessage) {
      if (message.t === 'entered') enter(message);
      else receive(message);
    },
    resize(width: number, height: number) {
      // Integer scaling only, otherwise pixels would differ in size.
      scale = Math.max(1, Math.floor(Math.min(width / MIN_WIDTH, height / MIN_HEIGHT)));
      screen = { width: width / scale / TILE, height: height / scale / TILE };
      root.scale.set(scale);
      root.position.set(Math.floor(width / 2), Math.floor(height / 2));
    },
    /** Time in seconds. Calls `send` for each step the player takes in the wanted direction. */
    update(time: number, direction: Vector, send: (direction: Vector) => void) {
      const seconds = time - lastTime;
      lastTime = time;
      if (!prediction) return;

      const position = prediction.update(seconds, direction, send);
      const others = interpolation.update(seconds).filter(({ id }) => id !== self);
      const visible = new Set([self, ...others.map(({ id }) => id)]);
      for (const [id, { sprite }] of actors)
        if (!visible.has(id)) {
          sprite.destroy();
          actors.delete(id);
        }
      draw({ id: self, ...position }, direction.x, direction.y, time);
      for (const other of others) draw(other, other.dx, other.dy, time);

      camera.position.set(-snap(position.x), -snap(position.y));
      tiles.update(position, screen, time);
    },
  };
}
