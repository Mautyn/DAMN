import {
  Kind,
  Look,
  middleOf,
  PICKAXE,
  TileMap,
  volley,
  type EntityState,
  type Flight,
  type Snapshot,
  type Vector,
} from '@damn/shared';
import { Container, Sprite, Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import type { WorldMessage } from './connection.js';
import { createInterpolation } from './interpolation.js';
import type { Aim } from './mouse.js';
import { createPrediction } from './prediction.js';
import { createProjectiles, createTrigger, type FlyingProjectile } from './projectiles.js';
import { createTileLayer, TILE } from './tileLayer.js';

const MIN_WIDTH = 320;
const MIN_HEIGHT = 200;
/** How high projectiles are drawn above the ground, so that they fly at the level of hands. */
const PROJECTILE_HEIGHT = 0.3;
/** How long the attack animation lasts. */
const ATTACK_SECONDS = 0.3;
/** Pixels. The colours are the outline and red of the palette. */
const HEALTH_BAR = { width: 14, height: 3, border: '#08070c', fill: '#881f2a' };

const PROJECTILES: Record<Look, AnimationName> = {
  [Look.pickaxe]: 'projectiles/pickaxe/fly',
};

type Facing = 'up' | 'down' | 'side';
interface Actor {
  root: Container;
  sprite: Sprite;
  /** Only for monsters, because the HP of other players is never shown. */
  health: { bar: Container; fill: Sprite } | null;
  facing: Facing;
}

export interface Input {
  direction: Vector;
  aim: Aim;
}
/** Tells the server what the player does. */
interface Actions {
  step: (direction: Vector) => void;
  shoot: (angle: number) => void;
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
  const projectileSprites = new Map<Flight, Sprite>();

  let self = 0;
  let map = new TileMap(0, 0);
  let tiles = createTileLayer(frames, map, ground, standing);
  let interpolation = createInterpolation();
  /** Starts with the first snapshot, which says where the player is. */
  let prediction: ReturnType<typeof createPrediction> | null = null;
  let projectiles = createProjectiles(map);
  const trigger = createTrigger(PICKAXE.rate);
  /** The last shot of the player, for the attack animation. */
  let attack = { time: -Infinity, angle: 0 };
  let scale = 1;
  let screen = { width: 0, height: 0 };
  let lastTime = 0;

  function enter(message: Extract<WorldMessage, { t: 'entered' }>) {
    self = message.self;
    map = new TileMap(message.width, message.height, message.tiles);
    tiles.destroy();
    tiles = createTileLayer(frames, map, ground, standing);
    interpolation = createInterpolation();
    projectiles = createProjectiles(map);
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

  function createActor(kind: Kind): Actor {
    const root = standing.addChild(new Container());
    const sprite = root.addChild(new Sprite());
    sprite.anchor.set(0.5, 1);
    if (kind === Kind.player) return { root, sprite, health: null, facing: 'down' };

    const { width, height, border, fill: colour } = HEALTH_BAR;
    const bar = root.addChild(new Container());
    bar.position.set(-width / 2, -TILE - height);
    const rectangle = (tint: string, inset: number) => {
      const part = bar.addChild(new Sprite(Texture.WHITE));
      part.tint = tint;
      part.position.set(inset);
      part.setSize(width - 2 * inset, height - 2 * inset);
      return part;
    };
    rectangle(border, 0);
    return { root, sprite, health: { bar, fill: rectangle(colour, 1) }, facing: 'down' };
  }

  /** Picks the animation and turns the character, by its last shot or by where it walks. */
  function animatePlayer(actor: Actor, id: number, dx: number, dy: number, time: number) {
    const walking = dx !== 0 || dy !== 0;
    const attacking = id === self && time - attack.time < ATTACK_SECONDS;
    const x = attacking ? Math.cos(attack.angle) : dx;
    const y = attacking ? Math.sin(attack.angle) : dy;
    // While walking diagonally the side view wins, and a shot turns to the nearest direction.
    const sideways = attacking ? Math.abs(x) >= Math.abs(y) : x !== 0;
    if (attacking || walking) actor.facing = sideways ? 'side' : y < 0 ? 'up' : 'down';
    // Only the side view is drawn facing one way.
    if (sideways) actor.sprite.scale.x = Math.sign(x);

    if (attacking) {
      const list = frames(`characters/welldigger/attack-${actor.facing}`);
      const progress = (time - attack.time) / ATTACK_SECONDS;
      return list[Math.floor(progress * list.length)] as Texture;
    }
    const list = frames(`characters/welldigger/${walking ? 'walk' : 'idle'}-${actor.facing}`);
    return list[Math.floor(time * (walking ? 8 : 2)) % list.length] as Texture;
  }

  function draw(entity: EntityState, dx: number, dy: number, time: number) {
    const { id, kind, x, y, health } = entity;
    let actor = actors.get(id);
    if (!actor) actors.set(id, (actor = createActor(kind)));
    if (kind === Kind.player) {
      actor.sprite.texture = animatePlayer(actor, id, dx, dy, time);
    } else {
      const list = frames('monsters/drowner/idle');
      actor.sprite.texture = list[Math.floor(time * 2) % list.length] as Texture;
    }
    if (actor.health) {
      actor.health.bar.visible = health < 1;
      actor.health.fill.width = Math.ceil((HEALTH_BAR.width - 2) * health);
    }
    actor.root.position.set(snap(x), snap(y));
    actor.root.zIndex = y;
  }

  function drawProjectiles(visible: FlyingProjectile[]) {
    const gone = new Map(projectileSprites);
    for (const { flight, position } of visible) {
      gone.delete(flight);
      let sprite = projectileSprites.get(flight);
      if (!sprite) {
        sprite = standing.addChild(new Sprite(frames(PROJECTILES[flight.shot.look])[0]));
        sprite.anchor.set(0.5);
        sprite.rotation = flight.shot.angle;
        projectileSprites.set(flight, sprite);
      }
      sprite.position.set(snap(position.x), snap(position.y - PROJECTILE_HEIGHT));
      sprite.zIndex = position.y;
    }
    for (const [flight, sprite] of gone) {
      sprite.destroy();
      projectileSprites.delete(flight);
    }
  }

  /** The direction from the middle of the character to the mouse, both as drawn. */
  function angleTo(aim: Aim, drawn: Vector) {
    const { x, y } = middleOf(drawn);
    const from = camera.toGlobal({ x: x * TILE, y: (y - PROJECTILE_HEIGHT) * TILE });
    return Math.atan2(aim.y - from.y, aim.x - from.x);
  }

  return {
    root,
    receive(message: WorldMessage) {
      if (message.t === 'entered') enter(message);
      else if (message.t === 'snapshot') receive(message);
      else projectiles.add(message.shot, interpolation.secondsSince(message.tick));
    },
    resize(width: number, height: number) {
      // Integer scaling only, otherwise pixels would differ in size.
      scale = Math.max(1, Math.floor(Math.min(width / MIN_WIDTH, height / MIN_HEIGHT)));
      screen = { width: width / scale / TILE, height: height / scale / TILE };
      root.scale.set(scale);
      root.position.set(Math.floor(width / 2), Math.floor(height / 2));
    },
    /** Time in seconds. Calls `actions` for each step and shot of the player. */
    update(time: number, { direction, aim }: Input, actions: Actions) {
      const seconds = time - lastTime;
      lastTime = time;
      if (!prediction) return;

      const position = prediction.update(seconds, direction, actions.step);
      camera.position.set(-snap(position.x), -snap(position.y));
      const others = interpolation.update(seconds).filter(({ id }) => id !== self);
      const visible = new Set([self, ...others.map(({ id }) => id)]);
      for (const [id, { root }] of actors)
        if (!visible.has(id)) {
          root.destroy({ children: true });
          actors.delete(id);
        }

      if (trigger(seconds, aim.held)) {
        attack = { time, angle: angleTo(aim, position) };
        actions.shoot(attack.angle);
        for (const shot of volley(PICKAXE, prediction.position(), attack.angle))
          projectiles.add(shot);
      }

      draw({ id: self, kind: Kind.player, health: 1, ...position }, direction.x, direction.y, time);
      for (const other of others) draw(other, other.dx, other.dy, time);
      const targets = others.filter(({ kind }) => kind !== Kind.player);
      drawProjectiles(projectiles.update(seconds, targets));

      tiles.update(position, screen, time);
    },
  };
}
