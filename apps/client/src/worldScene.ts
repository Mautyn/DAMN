import {
  paceAt,
  CLASS_ITEMS,
  CLASSES,
  equipmentOf,
  equippedStats,
  fireRate,
  fireRateOf,
  isByBoard,
  isByChest,
  isSafe,
  carriableOf,
  Kind,
  lairChestAt,
  Location,
  middleOf,
  MONSTER_NAMES,
  MONSTERS,
  TICKS_PER_SECOND,
  TileMap,
  volley,
  weaponOf,
  wellAt,
  type ClassId,
  type EntityState,
  type Equipment,
  type Flight,
  type Carriable,
  type Elixirs,
  type MonsterKind,
  type MonsterName,
  type Snapshot,
  type Vector,
} from '@damn/shared';
import { Container, Sprite, Texture } from 'pixi.js';
import { artScale } from './artScale.js';
import type { AnimationName } from './atlas.js';
import type { WorldMessage } from './connection.js';
import { HEARING } from './audio/worldSounds.js';
import { createDebris } from './debris.js';
import { createDrops } from './drops.js';
import { createEffects } from './effects.js';
import { createShapes, flashAt, flashStart, MONSTER_FLASH, PLAYER_FLASH } from './hitFlash.js';
import { createInterpolation } from './interpolation.js';
import { createLevelUp } from './levelUp.js';
import { LOOKS, rotationOf } from './looks.js';
import type { Aim } from './mouse.js';
import { createNicknames } from './nicknames.js';
import { createPortals } from './portals.js';
import { createPrediction } from './prediction.js';
import {
  createProjectiles,
  createTrigger,
  type FlyingProjectile,
  type Impact,
} from './projectiles.js';
import { shakeOffset } from './shake.js';
import { createTileLayer, TILE } from './tileLayer.js';
import { createTownDecorations } from './townDecorations.js';
import { createTownNight } from './townNight.js';
import { createVaultDecorations } from './vaultDecorations.js';

/** The panel that covers the right side of the screen, in art pixels. See .side-panel. */
const PANEL_WIDTH = 88;
/** How high projectiles are drawn above the ground, so that they fly at the level of hands. */
const PROJECTILE_HEIGHT = 0.3;
/** Tiles between two blocks of the trail of a projectile. */
const TRAIL_GAP = 0.6;
/** How visible the trails and splinters of others are. */
const OTHERS_ALPHA = 0.5;
/** How long the attack animation lasts. */
const ATTACK_SECONDS = 0.3;
/** Seconds between two requests to use the class item while its key is held. */
const ITEM_INTERVAL = 0.25;
/** How visible a player hidden from monsters is. */
const CLOAKED_ALPHA = 0.35;
/** Pixels. The colours are the outline and red of the palette. */
const HEALTH_BAR = { width: 14, height: 3, border: '#08070c', fill: '#881f2a' };

const monsterFrames = (kind: MonsterKind, animation: 'idle' | 'walk' | 'attack'): AnimationName =>
  `monsters/${MONSTER_NAMES.get(kind) as MonsterName}/${animation}`;

type Facing = 'up' | 'down' | 'side';
interface Actor {
  root: Container;
  sprite: Sprite;
  /** Not for players, because the HP of others is never shown, and not for bosses. */
  health: { bar: Container; fill: Sprite } | null;
  facing: Facing;
  /** The last shot, for the attack animation. */
  attack: { time: number; angle: number };
  /** The colour that covers it after a hit, and when that started. */
  flash: { cover: Sprite; time: number };
}

export interface Input {
  direction: Vector;
  aim: Aim;
  /** Whether the key of the class item is held. */
  item: boolean;
}
/** Tells the server what the player does. */
interface Actions {
  step: (direction: Vector) => void;
  shoot: (angle: number) => void;
  useItem: (target: Vector) => void;
}

/** The map with everyone on it. The camera follows the player's own character. */
export function createWorldScene(
  frames: (name: AnimationName) => Texture[],
  /** Whether the player wants the screen to shake. */
  shakes: () => boolean,
) {
  const root = new Container();
  root.visible = false;
  const camera = root.addChild(new Container());
  const ground = camera.addChild(new Container());
  /** On the ground, over the tiles. */
  const pavement = camera.addChild(new Container());
  const portals = createPortals(frames, camera.addChild(new Container()));
  /** Class items at work. On the ground, so that they never cover anyone or any projectile. */
  const marks = camera.addChild(new Container());
  /** Whatever stands on the ground, sorted so that nearer things cover farther ones. */
  const standing = camera.addChild(new Container({ sortableChildren: true }));
  /** Above everything else, so that a threat never hides behind a tree. */
  const threats = camera.addChild(new Container());
  const nicknames = createNicknames(
    camera.addChildAt(new Container({ sortableChildren: true }), camera.getChildIndex(threats)),
  );
  const celebration = camera.addChildAt(new Container(), camera.getChildIndex(threats));
  /** Covers everything but nicknames and threats. */
  let night: ReturnType<typeof createTownNight> | null = null;
  /** Only in town. */
  let decorations: { update?: (time: number) => void; destroy(): void } | null = null;
  const actors = new Map<number, Actor>();
  const shapeOf = createShapes();
  const projectileSprites = new Map<Flight, { sprite: Sprite; trail: number }>();
  /** The projectiles of other players. */
  const foreign = new WeakSet<Flight>();

  let self = 0;
  let location: Location = Location.town;
  let map = new TileMap(0, 0);
  let tiles = createTileLayer(frames, map, ground, standing);
  /** The tiles of the open chests in lairs. */
  let openChests: Vector[] = [];
  let interpolation = createInterpolation();
  /** Starts with the first snapshot, which says where the player is. */
  let prediction: ReturnType<typeof createPrediction> | null = null;
  let projectiles = createProjectiles(map);
  const trigger = createTrigger();
  /** What the player's own speed and fire rate depend on. */
  let hero: { class: ClassId; level: number; equipment: Equipment; elixirs: Elixirs } = {
    class: CLASSES[0].id,
    level: 1,
    equipment: {},
    elixirs: {},
  };
  const stats = () => equippedStats(hero.class, hero.level, hero.equipment, hero.elixirs);
  const drops = createDrops(frames, standing);
  /** What class items change in them. */
  const noBoost = { speed: 1, fireRate: 1 };
  let boost = noBoost;
  /** What is left for the class item, when it works again, and when the server was last asked to use it. */
  let mana = 0;
  let itemReady = 0;
  let itemAsked = -Infinity;
  let scale = 1;
  let screen = { width: 0, height: 0 };
  let lastTime = 0;
  /** The level in the last snapshot of this place. Unknown until the first one. */
  let level = Infinity;
  /** The HP in the last snapshot of this place. */
  let life = { hp: 0, maxHp: 0 };
  /** When the player was last hit, for the screen shake. */
  let hitTime = -Infinity;

  function enter(message: Extract<WorldMessage, { t: 'entered' }>) {
    self = message.self;
    location = message.location;
    hero = { ...hero, class: message.class, level: 1 };
    drops.receive([]);
    portals.receive([]);
    openChests = [];
    map = new TileMap(message.width, message.height, message.tiles);
    tiles.destroy();
    tiles = createTileLayer(frames, map, ground, standing);
    decorations?.destroy();
    decorations = null;
    if (location === Location.town)
      decorations = createTownDecorations(frames, map, pavement, standing);
    if (location === Location.vault) decorations = createVaultDecorations(frames, map, pavement);
    night?.destroy();
    night = null;
    // Home and the vault are dark places with lights.
    if (isSafe(location)) {
      night = createTownNight(map);
      camera.addChildAt(night.root, camera.getChildIndex(standing) + 1);
    }
    interpolation = createInterpolation();
    projectiles = createProjectiles(map);
    // Whoever stayed in the previous place did not die.
    for (const { root } of actors.values()) root.destroy({ children: true });
    actors.clear();
    debris.clear();
    prediction = null;
    effects.clear();
    levelUp.clear();
    level = Infinity;
    life = { hp: 0, maxHp: 0 };
    boost = noBoost;
    itemReady = 0;
    root.visible = true;
  }

  function receive(snapshot: Snapshot) {
    if (snapshot.level > level) levelUp.start();
    hero.level = level = snapshot.level;
    mana = snapshot.mana;
    const { hp, maxHp } = snapshot;
    // Taking off a ring lowers both, which does not hurt.
    if (hp < life.hp && maxHp >= life.maxHp) flash(self);
    life = { hp, maxHp };
    interpolation.receive(snapshot);
    if (prediction) prediction.receive(snapshot);
    else prediction = createPrediction(map, snapshot, () => stats().speed * boost.speed);
  }

  /** Shows that someone was hit. */
  function flash(id: number) {
    const shown = actors.get(id)?.flash;
    const kind = id === self ? PLAYER_FLASH : MONSTER_FLASH;
    if (shown) shown.time = flashStart(kind, shown.time, lastTime);
  }

  function equip({ items }: Extract<WorldMessage, { t: 'inventory' }>) {
    const carried: (Carriable | undefined)[] = [];
    for (const { position, item } of items) carried[position] = carriableOf(item);
    hero.equipment = equipmentOf(carried);
  }

  /** To whole screen pixels, so that nothing shakes while the camera moves. */
  const snap = (tiles: number) => Math.round(tiles * TILE * scale) / scale;
  const effects = createEffects(frames, marks, snap);
  const debris = createDebris(marks, snap);
  const levelUp = createLevelUp(frames, marks, celebration, snap);

  function createActor(kind: Kind): Actor {
    const root = standing.addChild(new Container());
    const sprite = root.addChild(new Sprite());
    sprite.anchor.set(0.5, 1);
    const attack = { time: -Infinity, angle: 0 };
    const cover = root.addChild(new Sprite());
    cover.anchor.set(0.5, 1);
    cover.tint = (kind === Kind.player ? PLAYER_FLASH : MONSTER_FLASH).colour;
    const flash = { cover, time: -Infinity };
    // The health of a boss is in the panel, see `createBossBar`.
    if (kind === Kind.player || MONSTERS[kind].name)
      return { root, sprite, health: null, facing: 'down', attack, flash };

    const { width, height, border, fill: colour } = HEALTH_BAR;
    const bar = root.addChild(new Container());
    const [picture] = frames(monsterFrames(kind, 'idle'));
    bar.position.set(-width / 2, -(picture?.height ?? TILE) - height);
    const rectangle = (tint: string, inset: number) => {
      const part = bar.addChild(new Sprite(Texture.WHITE));
      part.tint = tint;
      part.position.set(inset);
      part.setSize(width - 2 * inset, height - 2 * inset);
      return part;
    };
    rectangle(border, 0);
    const health = { bar, fill: rectangle(colour, 1) };
    return { root, sprite, health, facing: 'down', attack, flash };
  }

  /** The frame of the attack animation, or null when it is over. */
  function attackFrame({ attack }: Actor, name: AnimationName, time: number) {
    const list = frames(name);
    return list[Math.floor(((time - attack.time) / ATTACK_SECONDS) * list.length)] ?? null;
  }

  function animateMonster(actor: Actor, kind: MonsterKind, walking: boolean, time: number) {
    const list = frames(monsterFrames(kind, walking ? 'walk' : 'idle'));
    const frame = list[Math.floor(time * (walking ? 8 : 2)) % list.length] as Texture;
    return attackFrame(actor, monsterFrames(kind, 'attack'), time) ?? frame;
  }

  /** Picks the animation and turns the character, by its last shot or by where it walks. */
  function animatePlayer(
    actor: Actor,
    classId: ClassId,
    position: Vector,
    { x: dx, y: dy }: Vector,
    time: number,
  ) {
    const walking = dx !== 0 || dy !== 0;
    const { attack } = actor;
    const attacking = time - attack.time < ATTACK_SECONDS;
    const x = attacking ? Math.cos(attack.angle) : dx;
    const y = attacking ? Math.sin(attack.angle) : dy;
    // While walking diagonally the side view wins, and a shot turns to the nearest direction.
    const sideways = attacking ? Math.abs(x) >= Math.abs(y) : x !== 0;
    if (attacking || walking) actor.facing = sideways ? 'side' : y < 0 ? 'up' : 'down';
    // Only the side view is drawn facing one way.
    if (sideways) actor.sprite.scale.x = Math.sign(x);

    const list = frames(`characters/${classId}/${walking ? 'walk' : 'idle'}-${actor.facing}`);
    const pace = walking ? 8 * paceAt(map, position) : 2;
    const frame = list[Math.floor(time * pace) % list.length] as Texture;
    return attackFrame(actor, `characters/${classId}/attack-${actor.facing}`, time) ?? frame;
  }

  /** Covers a character that was just hit, in the picture it has right now. */
  function drawFlash({ sprite, flash: { cover, time: start } }: Actor, kind: Kind, time: number) {
    const now = flashAt(kind === Kind.player ? PLAYER_FLASH : MONSTER_FLASH, time - start);
    sprite.position.x = now?.shift ?? 0;
    cover.visible = !!now;
    if (!now) return;
    cover.texture = shapeOf(sprite.texture);
    cover.position.copyFrom(sprite.position);
    cover.scale.copyFrom(sprite.scale);
    cover.alpha = now.alpha * sprite.alpha;
  }

  function draw(entity: EntityState, dx: number, dy: number, time: number) {
    const { id, kind, x, y, health, class: classId = CLASSES[0].id } = entity;
    let actor = actors.get(id);
    if (!actor) actors.set(id, (actor = createActor(kind)));
    actor.sprite.texture =
      kind === Kind.player
        ? animatePlayer(actor, classId, entity, { x: dx, y: dy }, time)
        : animateMonster(actor, kind, dx !== 0 || dy !== 0, time);
    actor.sprite.alpha = effects.isCloaked(id) ? CLOAKED_ALPHA : 1;
    drawFlash(actor, kind, time);
    if (actor.health) {
      actor.health.bar.visible = health < 1;
      actor.health.fill.width = Math.ceil((HEALTH_BAR.width - 2) * health);
    }
    actor.root.position.set(snap(x), snap(y));
    actor.root.zIndex = y;
  }

  function drawProjectiles(visible: FlyingProjectile[], time: number) {
    const gone = new Map(projectileSprites);
    for (const { flight, position, heading, distance } of visible) {
      gone.delete(flight);
      const { look, hostile } = flight.shot;
      const { name, trail } = LOOKS[look];
      let drawn = projectileSprites.get(flight);
      if (!drawn) {
        const sprite = (hostile ? threats : standing).addChild(new Sprite());
        sprite.anchor.set(0.5);
        projectileSprites.set(flight, (drawn = { sprite, trail: distance }));
      }
      if (trail && distance - drawn.trail >= TRAIL_GAP) {
        drawn.trail = distance;
        const { x, y } = position;
        debris.trail({ x, y: y - PROJECTILE_HEIGHT }, trail, alphaOf(flight));
      }
      const { sprite } = drawn;
      sprite.rotation = rotationOf(look, heading, time);
      const list = frames(name);
      sprite.texture = list[Math.floor(time * 8) % list.length] as Texture;
      sprite.position.set(snap(position.x), snap(position.y - PROJECTILE_HEIGHT));
      sprite.zIndex = position.y;
    }
    for (const [flight, { sprite }] of gone) {
      sprite.destroy();
      projectileSprites.delete(flight);
    }
  }

  const alphaOf = (flight: Flight) => (foreign.has(flight) ? OTHERS_ALPHA : 1);

  function drawImpact({ flight, position, heading }: Impact) {
    debris.splinter(position, heading, LOOKS[flight.shot.look].splinters, alphaOf(flight));
  }

  /**
   * Whether a monster that is not there any more has died. Farther away it may only be out of
   * sight.
   */
  function hasDied({ health, root }: Actor, player: Vector) {
    return health && Math.hypot(root.x / TILE - player.x, root.y / TILE - player.y) < HEARING;
  }

  function fire({ shooter, shot, tick }: Extract<WorldMessage, { t: 'fired' }>) {
    const actor = actors.get(shooter);
    // A boss fires faster than it can be animated, so the animation under way goes on.
    if (actor && lastTime - actor.attack.time >= ATTACK_SECONDS)
      actor.attack = { time: lastTime, angle: shot.angle };
    // The player dodges in the present, so threats are not drawn in the past like everyone else.
    if (shot.hostile) projectiles.add(shot);
    else foreign.add(projectiles.add(shot, interpolation.secondsSince(tick)));
  }

  /** The direction from the middle of the character to the mouse, both as drawn. */
  function angleTo(aim: Aim, drawn: Vector) {
    const { x, y } = middleOf(drawn);
    const from = camera.toGlobal({ x: x * TILE, y: (y - PROJECTILE_HEIGHT) * TILE });
    return Math.atan2(aim.y - from.y, aim.x - from.x);
  }

  /** The point on the ground under a character whose middle, as drawn, is under the mouse. */
  function spotAt(aim: Aim): Vector {
    const { x, y } = camera.toLocal(aim);
    const feet = { x: x / TILE, y: y / TILE + PROJECTILE_HEIGHT };
    return { x: feet.x, y: 2 * feet.y - middleOf(feet).y };
  }

  return {
    root,
    receive(message: WorldMessage) {
      nicknames.receive(message);
      switch (message.t) {
        case 'entered':
          return enter(message);
        case 'snapshot':
          return receive(message);
        case 'fired':
          return fire(message);
        case 'inventory':
          return equip(message);
        case 'elixirs':
          hero.elixirs = message.elixirs;
          return;
        case 'drops':
          return drops.receive(message.drops);
        case 'portals':
          return portals.receive(message.portals);
        case 'chests':
          openChests = message.open;
          return tiles.openChests(openChests);
        case 'tiles':
          for (const { x, y, tile } of message.tiles) map.fill(tile, x, y);
          return message.tiles.forEach(tiles.redraw);
        case 'effects':
          return effects.receive(message.effects, self);
        case 'wave':
          return effects.wave(message);
        case 'struck':
          return message.monsters.forEach(flash);
        case 'status':
          boost = { speed: message.speed, fireRate: message.fireRate };
          itemReady = lastTime + message.cooldown / TICKS_PER_SECOND;
      }
    },
    /** Where the portal or the well next to the player leads, or null without one. */
    passage(): { to: Location; isFull: boolean } | null {
      if (!prediction) return null;
      const position = prediction.position();
      const to = wellAt(map, location, position);
      return portals.nearest(position) ?? (to === null ? null : { to, isFull: false });
    },
    /** Where the player is, or null before that is known. */
    position: () => prediction && prediction.position(),
    resize(width: number, height: number) {
      scale = artScale(width, height);
      screen = { width: width / scale / TILE, height: height / scale / TILE };
      root.scale.set(scale);
      // The player stands in the middle of what the panel leaves free.
      root.position.set(Math.floor((width - PANEL_WIDTH * scale) / 2), Math.floor(height / 2));
    },
    /** Whether the player stands by the ranking board in town. */
    atBoard: () => !!prediction && isByBoard(map, prediction.position()),
    /** Whether the player stands by the chest of the vault. */
    atChest: () => !!prediction && isByChest(map, prediction.position()),
    /** Whether the player stands by the chest of a lair whose miniboss is alive. */
    atClosedChest() {
      if (!prediction) return false;
      const chest = lairChestAt(map, prediction.position());
      return !!chest && !openChests.some(({ x, y }) => x === chest.x && y === chest.y);
    },
    /** The bag on the ground that the player stands by. */
    bag: () => prediction && drops.nearest(prediction.position()),
    /** Time in seconds. Calls `actions` for whatever the player does. */
    update(time: number, { direction, aim, item }: Input, actions: Actions) {
      const seconds = time - lastTime;
      lastTime = time;
      if (!prediction) return;

      const position = prediction.update(seconds, direction, actions.step);
      camera.position.set(-snap(position.x), -snap(position.y));
      const others = interpolation.update(seconds).filter(({ id }) => id !== self);
      const visible = new Set([self, ...others.map(({ id }) => id)]);
      for (const [id, actor] of actors)
        if (!visible.has(id)) {
          const { root, sprite } = actor;
          if (hasDied(actor, position)) {
            const feet = { x: root.x / TILE, y: root.y / TILE };
            debris.shatter(sprite.texture, feet, sprite.scale.x < 0);
          }
          root.destroy({ children: true });
          actors.delete(id);
        }

      const weapon = weaponOf(hero.class, hero.equipment);
      const rate =
        fireRate(weapon.rate, stats().dexterity) * fireRateOf(hero.equipment) * boost.fireRate;
      if (trigger(seconds, aim.held && !isSafe(location), rate)) {
        const angle = angleTo(aim, position);
        const actor = actors.get(self);
        if (actor) actor.attack = { time, angle };
        actions.shoot(angle);
        for (const shot of volley(weapon, prediction.position(), angle)) projectiles.add(shot);
      }

      const canUseItem =
        !isSafe(location) && time >= itemReady && mana >= CLASS_ITEMS[hero.class].mana;
      if (item && canUseItem && time - itemAsked >= ITEM_INTERVAL) {
        itemAsked = time;
        actions.useItem(spotAt(aim));
      }

      const me: EntityState = {
        id: self,
        kind: Kind.player,
        health: 1,
        class: hero.class,
        ...position,
      };
      draw(me, direction.x, direction.y, time);
      for (const other of others) draw(other, other.dx, other.dy, time);
      const drawn = new Map([me, ...others].map((entity) => [entity.id, entity]));
      effects.update(seconds, (player) => drawn.get(player));
      levelUp.update(seconds, position);
      nicknames.draw(
        others
          .filter(({ kind }) => kind === Kind.player)
          .map(({ id, x, y }) => ({ id, x: snap(x), y: snap(y) })),
      );
      const flying = projectiles.update(seconds, [me, ...others], (impact) => {
        if (impact.target?.id === self) hitTime = time;
        drawImpact(impact);
      });
      drawProjectiles(flying, time);
      debris.update(seconds);
      drops.draw(snap);
      portals.draw(snap, time);
      if (shakes()) {
        const offset = shakeOffset(time - hitTime);
        camera.position.x += offset.x;
        camera.position.y += offset.y;
      }

      tiles.update(position, screen, time);
      decorations?.update?.(time);
    },
  };
}
