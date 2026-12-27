import {
  CLASS_ITEMS,
  CLASSES,
  equipmentOf,
  equippedStats,
  fanOf,
  fireRate,
  fireRateOf,
  HIT_RADIUS,
  hitRadius,
  isByBoard,
  isByChest,
  isByCrack,
  secretOf,
  touchableAt,
  isByReeve,
  isDungeon,
  isSafe,
  carriableOf,
  Kind,
  lairChestAt,
  Location,
  middleOf,
  MONSTER_NAMES,
  MONSTERS,
  OverflowStage,
  paceAt,
  sentDirection,
  TICKS_PER_SECOND,
  TileMap,
  volley,
  weaponOf,
  stallAt,
  wellAt,
  windupOf,
  xpBetween,
  type ClassId,
  type Dye,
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
import { createCrowns } from './crowns.js';
import { createDebris } from './debris.js';
import type { Dresser } from './dyes.js';
import { createDrops } from './drops.js';
import { createEffects } from './effects.js';
import {
  createShapes,
  flashAt,
  flashStart,
  LAST_STAND_SECONDS,
  MONSTER_FLASH,
  PLAYER_FLASH,
  recoilAt,
} from './hitFlash.js';
import type { Exploration } from './exploration.js';
import { facingOf, mirrorOf, turn, WATCH_SECONDS, type Facing as Side } from './facing.js';
import { createFightParticles, HUGE, type Body } from './fightParticles.js';
import { createFarewells } from './farewells.js';
import { createHallDecorations } from './hallDecorations.js';
import { createHeroOutline } from './heroOutline.js';
import { createInterpolation } from './interpolation.js';
import { createLevelUp } from './levelUp.js';
import { LOOKS, rotationOf } from './looks.js';
import type { Aim } from './mouse.js';
import { createNicknames } from './nicknames.js';
import { createParticles } from './particles.js';
import { createPictureColours } from './pictureColours.js';
import { createPortals } from './portals.js';
import { createPrediction } from './prediction.js';
import {
  createProjectiles,
  createTrigger,
  type FlyingProjectile,
  type Impact,
} from './projectiles.js';
import { createTileLayer } from './tileLayer.js';
import { createTownDecorations } from './townDecorations.js';
import { createTownNight } from './townNight.js';
import { createVaultDecorations } from './vaultDecorations.js';
import { createView, TILE } from './view.js';
import { createAfflictions, createRites, GLOWS } from './rites.js';
import { createXpGains } from './xpGains.js';

/** The panel that covers the right side of the screen, in art pixels. See .side-panel. */
const PANEL_WIDTH = 88;
/** How far the point that shoots and gets hit is from the feet, which are to the south of it. */
const MIDDLE = -middleOf({ x: 0, y: 0 }).y;
/** How high above their feet characters shoot and get hit on the screen, at the level of hands. */
const HANDS = MIDDLE + 0.3;
/** Tiles between two blocks of the trail of a projectile. */
const TRAIL_GAP = 0.6;
/** How long after gaining XP a monster that disappears is taken for the one that gave it. */
const XP_SECONDS = 0.5;
/** Whoever is farther from where it was hit has jumped, and is not held there, in tiles. */
const MAX_HOLD = 1;
/** How visible the trails and splinters of others are. */
const OTHERS_ALPHA = 0.5;
/** How long the attack animation lasts. */
const ATTACK_SECONDS = 0.3;
/**
 * The light of a monster that is about to attack, in a colour reserved for threats and unlike the
 * pale flash of a hit. It grows from the first to the second alpha, and lasts at most so many
 * seconds.
 */
const WINDUP_GLOW = { colour: '#ffd92e', from: 0.15, to: 0.55, longest: 0.8 };
/** Seconds between two requests to use the class item while its key is held. */
const ITEM_INTERVAL = 0.25;
/** How visible a player hidden from monsters is. */
const CLOAKED_ALPHA = 0.35;
/** Pixels. The colours are the outline and red of the palette. */
const HEALTH_BAR = { width: 14, height: 3, border: '#08070c', fill: '#881f2a' };

const nameOf = (kind: MonsterKind) => MONSTER_NAMES.get(kind) as MonsterName;
const monsterFrames = (kind: MonsterKind, animation: 'idle' | 'walk' | 'attack'): AnimationName =>
  `monsters/${nameOf(kind)}/${animation}`;

type Facing = 'up' | 'down' | 'side';
interface Actor {
  kind: Kind;
  root: Container;
  sprite: Sprite;
  /** The point on the ground under the middle of its body, in tiles. */
  at: Vector;
  /**
   * How far below that point the feet are on the screen, in tiles. Something big is hit far above
   * its feet, which is to the north of them, so it has to turn around the point that is hit.
   */
  feet: number;
  /** Not for players, because the HP of others is never shown, and not for bosses. */
  health: { bar: Container; fill: Sprite } | null;
  /**
   * Where it looks, as a direction in the world, so that it shows another side when the camera
   * turns. From the side it is seen when it looks at least `1 / sideways` as much to the side as up
   * or down.
   */
  look: Vector & { sideways: number };
  /** Which way a monster looks on the screen. Players have pictures for every direction instead. */
  facing: Side | null;
  /** The last shot, for the attack animation. */
  attack: { time: number; angle: number };
  /** Lights up while it is about to attack, and when that started, or null. */
  windup: { glow: Sprite; time: number | null };
  /** Whether it is getting away right now, which looks like its attack. */
  escapes: boolean;
  /** The colour that covers it after a hit, and when that started. */
  flash: { cover: Sprite; time: number };
  /** When the player's last hit threw it back, where it was then and which way, in the world. */
  recoil: { time: number; at: Vector; heading: number };
  /** Since when it has been dead and only stands there, and whether the player gets XP for it. */
  end: { time: number; isMine: boolean } | null;
}

export interface Input {
  /** Where to walk, on the screen. */
  direction: Vector;
  /** Which way the camera turns: -1 is left, 1 is right. */
  rotation: number;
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
  exploration: Exploration,
  dress: Dresser,
  /** One blow of the player has killed at least three monsters. */
  onTriple: () => void,
) {
  const root = new Container();
  root.visible = false;
  const camera = root.addChild(new Container());
  const view = createView();
  const ground = camera.addChild(new Container());
  ground.cacheAsTexture({ resolution: 1, antialias: false, scaleMode: 'nearest' });
  const walls = camera.addChild(new Container({ sortableChildren: true }));
  /** On the ground, over the tiles. */
  const pavement = camera.addChild(new Container());
  const portals = createPortals(frames, camera.addChild(new Container()));
  /** Class items at work. On the ground, so that they never cover anyone or any projectile. */
  const marks = camera.addChild(new Container());
  /** Whatever stands on the ground, sorted so that nearer things cover farther ones. */
  const standing = camera.addChild(new Container({ sortableChildren: true }));
  const silhouettes = camera.addChild(new Container());
  const outline = createHeroOutline(standing, silhouettes);
  /** Above everything else, so that a threat never hides behind a tree. */
  const threats = camera.addChild(new Container());
  const nicknames = createNicknames(
    camera.addChildAt(new Container({ sortableChildren: true }), camera.getChildIndex(threats)),
  );
  const crowns = createCrowns(
    frames,
    camera.addChildAt(new Container(), camera.getChildIndex(threats)),
  );
  const celebration = camera.addChildAt(new Container(), camera.getChildIndex(threats));
  /** Strikes of class items on monsters, for a moment. */
  const blows = camera.addChildAt(new Container(), camera.getChildIndex(threats));
  /** Blocks that fly for a moment, on the ground and above everyone but the threats. */
  const particles = createParticles(
    {
      ground: marks.addChild(new Container()),
      air: camera.addChildAt(new Container(), camera.getChildIndex(threats)),
    },
    view,
  );
  const fight = createFightParticles(particles, onTriple);
  const coloursOf = createPictureColours();
  /** Covers everything but nicknames and threats. */
  let night: ReturnType<typeof createTownNight> | null = null;
  /** Only in the safe places. */
  let decorations: { update(time: number): void; destroy(): void } | null = null;
  const actors = new Map<number, Actor>();
  const shapeOf = createShapes();
  /** What everyone here wears. */
  let dyes = new Map<number, Dye | null>();
  const projectileSprites = new Map<
    Flight,
    { sprite: Sprite; glow: Sprite | null; trail: number }
  >();
  /** The projectiles of other players. */
  const foreign = new WeakSet<Flight>();

  let self = 0;
  let location: Location = Location.town;
  let map = new TileMap(0, 0);
  const createTiles = () =>
    createTileLayer(frames, map, view, ground, walls, standing, exploration.isKnown);
  let tiles = createTiles();
  exploration.onFound((found) => tiles.redrawAround(found));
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
  const noBoost = { speed: 1, fireRate: 1, fans: false };
  let boost = noBoost;
  /** What is left for the class item, when it works again, and when the server was last asked to use it. */
  let mana = 0;
  let itemReady = 0;
  let itemAsked = -Infinity;
  let screen = { width: 0, height: 0 };
  let lastTime = 0;
  /** The level and XP in the last snapshot of this place. Unknown until the first one. */
  let progress: { level: number; xp: number } | null = null;
  /** When the player last gained XP. */
  let xpGained = -Infinity;
  /** The HP in the last snapshot of this place. */
  let life = { hp: 0, maxHp: 0 };

  function enter(message: Extract<WorldMessage, { t: 'entered' }>) {
    self = message.self;
    location = message.location;
    hero = { ...hero, class: message.class, level: 1 };
    drops.receive([]);
    portals.receive([]);
    openChests = [];
    map = new TileMap(message.width, message.height, message.tiles);
    tiles.destroy();
    tiles = createTiles();
    decorations?.destroy();
    decorations = null;
    if (location === Location.town)
      decorations = createTownDecorations(frames, map, view, pavement, standing);
    if (location === Location.vault)
      decorations = createVaultDecorations(frames, map, view, pavement);
    if (location === Location.mootHall)
      decorations = createHallDecorations(frames, map, view, pavement);
    night?.destroy();
    night = null;
    // Home, the vault and the Moot Hall are dark places with lights.
    if (isSafe(location)) {
      night = createTownNight(map, view);
      camera.addChildAt(night.root, camera.getChildIndex(silhouettes) + 1);
    }
    interpolation = createInterpolation();
    projectiles = createProjectiles(map);
    // Whoever stayed in the previous place did not die.
    for (const { root } of actors.values()) root.destroy({ children: true });
    actors.clear();
    debris.clear();
    particles.clear();
    fight.clear();
    xpGained = -Infinity;
    prediction = null;
    effects.clear();
    levelUp.clear();
    xpGains.clear();
    farewells.clear();
    rites.clear();
    afflictions.clear();
    progress = null;
    life = { hp: 0, maxHp: 0 };
    boost = noBoost;
    itemReady = 0;
    root.visible = true;
  }

  function receive(snapshot: Snapshot) {
    const { level, xp } = snapshot;
    if (progress) {
      if (level > progress.level) {
        levelUp.start();
        fight.levelUp(snapshot);
      }
      const gained = xpBetween(progress, snapshot);
      if (gained > 0) {
        xpGains.add(gained);
        xpGained = lastTime;
      }
    }
    progress = { level, xp };
    hero.level = level;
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

  /** What the particles of a hit or a death need to know about someone. */
  function bodyOf({ sprite: { texture }, at, feet }: Actor): Body {
    return {
      at,
      height: texture.height / TILE / 2 - feet,
      size: texture.width / TILE,
      colours: coloursOf(texture),
    };
  }

  /** The player has hurt this monster. */
  function strike(id: number) {
    flash(id);
    const actor = actors.get(id);
    const from = prediction?.position();
    if (!actor?.root.visible || actor.end || !from) return;
    const { at, recoil } = actor;
    const body = bodyOf(actor);
    const heading = Math.atan2(at.y - from.y, at.x - from.x);
    fight.hit(id, body, heading);
    // Nothing stops someone huge. Like the flash, a recoil ends before the next one.
    if (body.size < HUGE && !recoilAt(lastTime - recoil.time))
      actor.recoil = { time: lastTime, at, heading };
  }

  function equip({ items }: Extract<WorldMessage, { t: 'inventory' }>) {
    const carried: (Carriable | undefined)[] = [];
    for (const { position, item } of items) carried[position] = carriableOf(item);
    hero.equipment = equipmentOf(carried);
  }

  const effects = createEffects(frames, marks, blows, view, particles);
  const debris = createDebris(marks, view);
  const levelUp = createLevelUp(frames, marks, celebration, view);
  const xpGains = createXpGains(celebration, view);
  const farewells = createFarewells(celebration, view);
  const rites = createRites(celebration, view);
  const afflictions = createAfflictions(celebration, view);

  function createActor(kind: Kind): Actor {
    const root = standing.addChild(new Container());
    const sprite = root.addChild(new Sprite());
    sprite.anchor.set(0.5, 1);
    const cover = root.addChild(new Sprite());
    cover.anchor.set(0.5, 1);
    cover.tint = (kind === Kind.player ? PLAYER_FLASH : MONSTER_FLASH).colour;
    const glow = root.addChildAt(new Sprite(), root.getChildIndex(cover));
    glow.anchor.set(0.5, 1);
    glow.tint = WINDUP_GLOW.colour;
    const actor = {
      kind,
      root,
      sprite,
      at: { x: 0, y: 0 },
      feet: hitRadius(kind) - HIT_RADIUS,
      look: { x: 0, y: 1, sideways: 1 },
      facing: null,
      attack: { time: -Infinity, angle: 0 },
      windup: { glow, time: null },
      escapes: false,
      flash: { cover, time: -Infinity },
      recoil: { time: -Infinity, at: { x: 0, y: 0 }, heading: 0 },
      end: null,
    };
    // The health of a boss is in the panel, see `createBossBar`.
    if (kind === Kind.player || MONSTERS[kind].name) return { ...actor, health: null };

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
    return { ...actor, health: { bar, fill: rectangle(colour, 1) } };
  }

  /** The frame of the attack animation, or null when it is over. */
  function attackFrame({ attack }: Actor, name: AnimationName, time: number) {
    const list = frames(name);
    return list[Math.floor(((time - attack.time) / ATTACK_SECONDS) * list.length)] ?? null;
  }

  function animateMonster(actor: Actor, kind: MonsterKind, walking: boolean, time: number) {
    const list = frames(monsterFrames(kind, walking ? 'walk' : 'idle'));
    const { recoil } = actor;
    // Only its steps stop. An attack goes on, or its warning would come late.
    const now = recoilAt(time - recoil.time)?.isStopped ? recoil.time : time;
    const frame = list[Math.floor(now * (walking ? 8 : 2)) % list.length] as Texture;
    const attack = monsterFrames(kind, 'attack');
    const last = actor.escapes ? frames(attack).at(-1) : null;
    const ready = actor.windup.time === null ? null : frames(attack)[0];
    return attackFrame(actor, attack, time) ?? ready ?? last ?? frame;
  }

  /** Turns a monster to the closest player after an attack, and otherwise to where it walks. */
  function turnMonster(
    actor: Actor,
    kind: MonsterKind,
    position: Vector,
    step: Vector,
    time: number,
  ) {
    // Bosses are drawn from the front, and what they hold would change hands all the time.
    if (MONSTERS[kind].rank === 'boss') return;
    const isWatching = !actor.escapes && time - actor.attack.time < WATCH_SECONDS;
    const target = isWatching ? closestPlayer(position) : null;
    const across = target && view.toScreen({ x: target.x - position.x, y: target.y - position.y });
    const speed = view.toScreen(step).x * TICKS_PER_SECOND;
    const name = nameOf(kind);
    actor.facing = turn(actor.facing ?? facingOf(name), across && across.x, speed, time);
    actor.sprite.scale.x = mirrorOf(name, actor.facing);
  }

  function closestPlayer({ x, y }: Vector) {
    let closest: Vector | null = null;
    let least = Infinity;
    for (const { kind, at } of actors.values()) {
      const distance = Math.hypot(at.x - x, at.y - y);
      if (kind !== Kind.player || distance >= least) continue;
      closest = at;
      least = distance;
    }
    return closest;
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
    // While walking diagonally the side view wins, and a shot turns to the nearest direction.
    if (attacking)
      actor.look = { x: Math.cos(attack.angle), y: Math.sin(attack.angle), sideways: 1 };
    else if (walking) actor.look = { x: dx, y: dy, sideways: 2 };
    const { x, y } = view.toScreen(actor.look);
    const sideways = Math.abs(x) * actor.look.sideways >= Math.abs(y);
    const facing: Facing = sideways ? 'side' : y < 0 ? 'up' : 'down';
    // Only the side view is drawn facing one way.
    if (sideways) actor.sprite.scale.x = Math.sign(x);

    const list = frames(`characters/${classId}/${walking ? 'walk' : 'idle'}-${facing}`);
    const pace = walking ? 8 * paceAt(map, position) : 2;
    const frame = list[Math.floor(time * pace) % list.length] as Texture;
    return attackFrame(actor, `characters/${classId}/attack-${facing}`, time) ?? frame;
  }

  /** Lights up a monster more and more until it attacks, in the picture it has right now. */
  function drawWindup({ sprite, windup }: Actor, kind: Kind, time: number) {
    const { glow, time: start } = windup;
    const age = start === null ? 0 : time - start;
    // The attack may have been lost on the way, for example when the monster went out of sight.
    if (kind === Kind.player || age > WINDUP_GLOW.longest) windup.time = null;
    glow.visible = kind !== Kind.player && windup.time !== null;
    if (kind === Kind.player || !glow.visible) return;
    glow.texture = shapeOf(sprite.texture);
    glow.position.copyFrom(sprite.position);
    glow.scale.copyFrom(sprite.scale);
    const { from, to } = WINDUP_GLOW;
    glow.alpha = from + (to - from) * Math.min(1, age / windupOf(MONSTERS[kind]));
  }

  /** Moves and covers a character that was just hit, in the picture it has right now. */
  function drawFlash(actor: Actor, kind: Kind, time: number) {
    const { sprite, flash, recoil } = actor;
    const now = flashAt(kind === Kind.player ? PLAYER_FLASH : MONSTER_FLASH, time - flash.time);
    const thrown = recoilAt(time - recoil.time);
    if (thrown) {
      const { x, y } = view.toScreen({ x: Math.cos(recoil.heading), y: Math.sin(recoil.heading) });
      sprite.position.set(Math.round(x * thrown.shift), Math.round(y * thrown.shift));
    } else sprite.position.set(now?.shift ?? 0, 0);
    coverWith(actor, now?.alpha ?? 0);
  }

  /** Covers this much of a character with the colour of its flash. */
  function coverWith({ sprite, flash: { cover } }: Actor, alpha: number) {
    cover.visible = alpha > 0;
    if (!cover.visible) return;
    cover.texture = shapeOf(sprite.texture);
    cover.position.copyFrom(sprite.position);
    cover.scale.copyFrom(sprite.scale);
    cover.alpha = alpha * sprite.alpha;
  }

  /** Where a character is drawn that is at this point. A hit holds it where it was. */
  function heldAt({ recoil }: Actor, at: Vector, time: number): Vector {
    const left = recoilAt(time - recoil.time)?.left ?? 0;
    const x = recoil.at.x - at.x;
    const y = recoil.at.y - at.y;
    return Math.hypot(x, y) > MAX_HOLD ? at : { x: at.x + x * left, y: at.y + y * left };
  }

  function place({ root, at, feet }: Actor) {
    root.position.copyFrom(view.place(at, { x: 0, y: feet }));
    root.zIndex = view.depth(at) + feet;
  }

  /** The picture of a monster that has just died stands still for a moment. */
  function stand(actor: Actor, isMine: boolean, time: number) {
    actor.end = { time, isMine };
    if (actor.health) actor.health.bar.visible = false;
    actor.windup.glow.visible = false;
    coverWith(actor, MONSTER_FLASH.steps[0] ?? 0);
  }

  /** Then it bursts. */
  function burst(id: number, actor: Actor, isMine: boolean) {
    const { sprite, at, feet } = actor;
    debris.shatter(sprite.texture, at, feet, sprite.scale.x < 0);
    fight.death(id, bodyOf(actor), isMine ? () => prediction?.position() : undefined);
  }

  function draw(entity: EntityState, dx: number, dy: number, time: number) {
    const { id, kind, x, y, health, class: classId = CLASSES[0].id } = entity;
    let actor = actors.get(id);
    if (!actor) actors.set(id, (actor = createActor(kind)));
    if (health === 0 && !actor.escapes) {
      actor.escapes = true;
      actor.attack = { time, angle: 0 };
      farewells.add({ x, y });
    }
    if (kind !== Kind.player) turnMonster(actor, kind, entity, { x: dx, y: dy }, time);
    actor.sprite.texture =
      kind === Kind.player
        ? dress(
            animatePlayer(actor, classId, entity, { x: dx, y: dy }, time),
            classId,
            dyes.get(id) ?? null,
            time,
          )
        : animateMonster(actor, kind, dx !== 0 || dy !== 0, time);
    actor.sprite.alpha = effects.isCloaked(id) ? CLOAKED_ALPHA : 1;
    actor.sprite.tint = (id === self ? afflictions.tint() : rites.tintOf(id)) ?? 0xffffff;
    drawFlash(actor, kind, time);
    drawWindup(actor, kind, time);
    if (actor.health) {
      actor.health.bar.visible = health > 0 && health < 1;
      actor.health.fill.width = Math.ceil((HEALTH_BAR.width - 2) * health);
    }
    // Players are always there to be found, but a monster in the dark would give its room away.
    actor.root.visible = kind === Kind.player || exploration.isKnown(Math.floor(x), Math.floor(y));
    actor.at = heldAt(actor, { x, y: y - actor.feet }, time);
    actor.end = null;
    place(actor);
    if (id !== self) return;
    const { zIndex } = actor.root;
    outline.update(actor.root, actor.sprite, (...area) => tiles.covers(zIndex, ...area));
  }

  /** The point where the feet are of whoever a projectile at this point would hit in the middle. */
  const below = ({ x, y }: Vector): Vector => ({ x, y: y + MIDDLE });

  function drawProjectiles(visible: FlyingProjectile[], time: number) {
    const gone = new Map(projectileSprites);
    for (const { flight, position, heading, distance } of visible) {
      gone.delete(flight);
      const { look, hostile } = flight.shot;
      const { name, trail } = LOOKS[look];
      let drawn = projectileSprites.get(flight);
      if (!drawn) {
        const layer = hostile ? threats : standing;
        const { affliction } = flight.shot;
        const glow = affliction ? layer.addChild(new Sprite()) : null;
        glow?.anchor.set(0.5);
        if (glow && affliction) glow.tint = GLOWS[affliction];
        const sprite = layer.addChild(new Sprite());
        sprite.anchor.set(0.5);
        projectileSprites.set(flight, (drawn = { sprite, glow, trail: distance }));
      }
      if (trail && distance - drawn.trail >= TRAIL_GAP) {
        drawn.trail = distance;
        fight.trail(below(position), HANDS, trail, alphaOf(flight));
      }
      const { sprite, glow } = drawn;
      sprite.rotation = rotationOf(look, heading + view.angle(), time);
      const list = frames(name);
      sprite.texture = list[Math.floor(time * 8) % list.length] as Texture;
      sprite.position.copyFrom(view.place(below(position), { x: 0, y: -HANDS }));
      sprite.zIndex = view.depth(below(position)) - MIDDLE;
      if (!glow) continue;
      glow.texture = shapeOf(sprite.texture);
      glow.rotation = sprite.rotation;
      glow.position.copyFrom(sprite.position);
      // It beats, so that it is not taken for another kind of projectile.
      glow.scale.set(Math.floor(time * 6) % 2 ? 1.6 : 1.35);
      glow.alpha = 0.5;
    }
    for (const [flight, { sprite, glow }] of gone) {
      sprite.destroy();
      glow?.destroy();
      projectileSprites.delete(flight);
    }
  }

  const alphaOf = (flight: Flight) => (foreign.has(flight) ? OTHERS_ALPHA : 1);

  function drawImpact({ flight, position, heading, target }: Impact) {
    if (target && !flight.shot.hostile && !foreign.has(flight)) rites.hit(target.id);
    const { splinters } = LOOKS[flight.shot.look];
    fight.splinters(below(position), HANDS, heading, splinters, alphaOf(flight));
  }

  /**
   * Whether a monster that is not there any more has died. Farther away it may only be out of
   * sight.
   */
  function hasDied({ kind, escapes, at }: Actor, player: Vector) {
    const isNear = Math.hypot(at.x - player.x, at.y - player.y) < HEARING;
    return kind !== Kind.player && !escapes && isNear;
  }

  const attackFrames = ({ kind }: Actor) =>
    kind === Kind.player ? 1 : frames(monsterFrames(kind, 'attack')).length;

  /** Lights up the monsters that are about to attack and puts out those that were stopped. */
  function warn({ started, stopped }: Extract<WorldMessage, { t: 'windup' }>) {
    const set = (id: number, time: number | null) => {
      const windup = actors.get(id)?.windup;
      if (windup) windup.time = time;
    };
    for (const id of started) set(id, lastTime);
    for (const id of stopped) set(id, null);
  }

  function fire({ shooter, shot, tick }: Extract<WorldMessage, { t: 'fired' }>) {
    const actor = actors.get(shooter);
    // A boss fires faster than it can be animated, so the animation under way goes on.
    if (actor && lastTime - actor.attack.time >= ATTACK_SECONDS) {
      // Whoever has shown the first frame as a warning goes on with the second one.
      const shown = actor.windup.time === null ? 0 : ATTACK_SECONDS / attackFrames(actor);
      actor.attack = { time: lastTime - shown, angle: shot.angle };
    }
    if (actor) actor.windup.time = null;
    // The player dodges in the present, so threats are not drawn in the past like everyone else.
    if (shot.hostile) projectiles.add(shot, 0, shooter);
    else foreign.add(projectiles.add(shot, interpolation.secondsSince(tick), shooter));
  }

  /** The direction in the world from the hands of the character to the mouse, both as drawn. */
  function angleTo(aim: Aim, drawn: Vector) {
    const from = camera.toGlobal(view.place(drawn, { x: 0, y: -HANDS }));
    return Math.atan2(aim.y - from.y, aim.x - from.x) - view.angle();
  }

  /** The point on the ground under a character whose hands, as drawn, are under the mouse. */
  function spotAt(aim: Aim): Vector {
    const { x, y } = camera.toLocal(aim);
    return view.pointAt({ x, y: y + HANDS * TILE });
  }

  /** From a direction on the screen to the one in the world that the server gets. */
  function towards(direction: Vector) {
    if (view.angle() === 0) return direction;
    const { x, y } = view.toWorld(direction);
    // As long as it can be, so that rounding it does not slow the player down.
    const longest = Math.max(Math.abs(x), Math.abs(y));
    return longest === 0 ? direction : sentDirection({ x: x / longest, y: y / longest });
  }

  return {
    root,
    receive(message: WorldMessage) {
      nicknames.receive(message);
      crowns.receive(message);
      switch (message.t) {
        case 'entered':
          return enter(message);
        case 'players':
          dyes = new Map(message.players.map(({ id, dye }) => [id, dye]));
          return;
        case 'snapshot':
          return receive(message);
        case 'fired':
          return fire(message);
        case 'windup':
          return warn(message);
        case 'disarmed':
          return projectiles.removeOf(message.shooter);
        case 'inventory':
          return equip(message);
        case 'elixirs':
          hero.elixirs = message.elixirs;
          return;
        case 'drops':
          drops.receive(message.drops);
          return fight.receive(drops.bags());
        case 'portals':
          return portals.receive(message.portals, isDungeon(location));
        case 'chests':
          openChests = message.open;
          return tiles.openChests(openChests);
        case 'tiles':
          for (const { x, y, tile } of message.tiles) map.fill(tile, x, y);
          return tiles.redrawAround(message.tiles);
        case 'effects':
          return effects.receive(message.effects, self);
        case 'wave':
          return effects.wave(message);
        case 'overflow':
          // Everyone who climbs out comes with a wave, and so does the chest.
          if (message.well && message.well.stage !== OverflowStage.rumble)
            effects.wave(message.well);
          return;
        case 'strikes':
          return effects.strike(message.special, message.spots);
        case 'feat': {
          const sprite = actors.get(message.player)?.sprite;
          const picture = sprite && { texture: sprite.texture, mirrored: sprite.scale.x < 0 };
          return effects.feat(message, self, picture ?? null);
        }
        case 'rite':
          return rites.set(message.rite);
        case 'afflictions':
          return afflictions.set(message.afflictions.map(({ id }) => id));
        case 'struck':
          return message.monsters.forEach(strike);
        case 'status':
          boost = { speed: message.speed, fireRate: message.fireRate, fans: message.fans };
          itemReady = lastTime + message.cooldown / TICKS_PER_SECOND;
      }
    },
    /** Where the portal or the well next to the player leads, or null without one. */
    passage(): { to: Location; isFull: boolean; id?: number } | null {
      if (!prediction) return null;
      const position = prediction.position();
      const to = wellAt(map, location, position);
      return portals.nearest(position) ?? (to === null ? null : { to, isFull: false });
    },
    /** How far the world is turned clockwise on the screen, in radians. */
    angle: view.angle,
    /** From a direction in the world to one on the screen. */
    toScreen: view.toScreen,
    /** Whether a rim shows the player's own character. */
    showRim: outline.showRim,
    /** Turns the camera back to where north is up. */
    resetView: view.reset,
    /** Where the player is, or null before that is known. */
    position: () => prediction && prediction.position(),
    resize(width: number, height: number) {
      const scale = artScale(width, height);
      view.resize(scale);
      screen = { width: width / scale / TILE, height: height / scale / TILE };
      root.scale.set(scale);
      // The player stands in the middle of what the panel leaves free.
      root.position.set(Math.floor((width - PANEL_WIDTH * scale) / 2), Math.floor(height / 2));
    },
    /** The shop of the stall that the player stands by, or null. */
    stall: () => prediction && stallAt(map, prediction.position()),
    /** Whether the player stands by the ranking board in town. */
    atBoard: () => !!prediction && isByBoard(map, prediction.position()),
    /** Whether the player stands by the reeve, who gives the daily missions. */
    atReeve: () => !!prediction && isByReeve(map, prediction.position()),
    /** Whether the player stands by the chest of the vault. */
    atChest: () => !!prediction && isByChest(map, prediction.position()),
    /** Whether the player stands by the chest of a lair whose miniboss is alive. */
    atClosedChest() {
      if (!prediction) return false;
      const chest = lairChestAt(map, prediction.position());
      return !!chest && !openChests.some(({ x, y }) => x === chest.x && y === chest.y);
    },
    /** What the player can do next to an object that opens a secret, or null without one. */
    touch() {
      const condition = secretOf(location)?.condition;
      if (!prediction || condition?.by !== 'touch') return null;
      return touchableAt(map, location, prediction.position()) && condition.action;
    },
    /** What the wall that hides a secret boss suggests to a player next to it. */
    hint: () =>
      prediction && isByCrack(map, prediction.position()) ? secretOf(location)?.hint : undefined,
    /** The bag on the ground that the player stands by. */
    bag: () => prediction && drops.nearest(prediction.position()),
    /** Time in seconds. Calls `actions` for whatever the player does. */
    update(time: number, { direction: wanted, rotation, aim, item }: Input, actions: Actions) {
      const seconds = time - lastTime;
      lastTime = time;
      if (!prediction) return;

      const direction = towards(wanted);
      const position = prediction.update(seconds, direction, actions.step);
      exploration.look(position);
      view.update(seconds, rotation, position);
      const middle = view.place(position);
      camera.position.set(-middle.x, -middle.y);
      const origin = view.origin();
      ground.position.set(origin.x, origin.y);
      ground.rotation = view.angle();
      const others = interpolation.update(seconds).filter(({ id }) => id !== self);
      const visible = new Set([self, ...others.map(({ id }) => id)]);
      for (const [id, actor] of actors)
        if (!visible.has(id)) {
          // What happens in the dark stays there.
          if (!actor.end && actor.root.visible && hasDied(actor, position))
            stand(actor, time - xpGained < XP_SECONDS, time);
          if (actor.end && time - actor.end.time < LAST_STAND_SECONDS) {
            place(actor);
            continue;
          }
          if (actor.end) burst(id, actor, actor.end.isMine);
          actor.root.destroy({ children: true });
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
        const fired = boost.fans ? fanOf(hero.class, weapon) : weapon;
        // Only the first attack from hiding is a fan, and the server says so too late for the next.
        if (hero.class === 'shade' && boost.fans) {
          effects.lunge(position, angle);
          boost = { ...boost, fans: false };
        }
        const shots = volley(fired, prediction.position(), angle);
        for (const shot of shots) projectiles.add(shot);
        const [first] = shots;
        // From the feet of the picture, a step in front of it.
        const front = { x: position.x + Math.cos(angle) / 2, y: position.y + Math.sin(angle) / 2 };
        if (first) fight.launch(front, HANDS, angle, LOOKS[first.look].splinters);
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
      xpGains.update(seconds, position, levelUp.isOn());
      farewells.update(seconds);
      afflictions.update(position);
      rites.update(
        seconds,
        (id) => drawn.get(id),
        (id) => actors.get(id)?.sprite.height ?? TILE,
      );
      nicknames.draw(
        others
          .filter(({ kind }) => kind === Kind.player)
          .map(({ id, x, y }) => ({ id, ...view.place({ x, y }) })),
      );
      crowns.draw(
        others.flatMap(({ id, kind }) => {
          const actor = actors.get(id);
          if (!actor || kind === Kind.player) return [];
          const { x, y } = actor.root.position;
          const [picture] = frames(monsterFrames(kind, 'idle'));
          return [{ id, x, y, height: picture?.height ?? TILE }];
        }),
      );
      const flying = projectiles.update(seconds, [me, ...others], drawImpact);
      drawProjectiles(flying, time);
      debris.update(seconds);
      fight.update(seconds, position);
      particles.update(seconds);
      drops.draw(view);
      portals.draw(view, time);

      tiles.update(position, screen, time);
      decorations?.update(time);
      night?.update(middle, screen.width * TILE, screen.height * TILE);
    },
  };
}
