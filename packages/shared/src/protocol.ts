import { ADMIN_ORDERS, type AdminOrder } from './admin.js';
import { AFFLICTIONS, type Affliction } from './affliction.js';
import { CLASSES, type ClassId } from './character.js';
import type { Losses } from './death.js';
import { CURSE_IDS, type CurseId } from './curse.js';
import { ELIXIR_STATS, type Elixirs } from './elixir.js';
import { ALL_POSITIONS, POSITIONS } from './item.js';
import type { Location } from './location.js';
import type { MonsterKind } from './monster.js';
import type { Vector } from './movement.js';
import type { CrownedState, Nemesis } from './nemesis.js';
import { POTION_KINDS, type PotionKind } from './potion.js';
import type { Tile } from './map.js';
import type { OverflowStage, OverflowState } from './overflow.js';
import type { Look, Motion, Shot } from './projectile.js';
import { FEATS, type Feat } from './classItem.js';
import { DYES, WARES, type Dye } from './shop.js';
import { SPECIAL_IDS, type SpecialId } from './special.js';
import type { QuestState } from './quest.js';
import type { PortalState } from './travel.js';

/**
 * Binary protocol between the client and the server. Every WebSocket message is one frame:
 * a type byte followed by big-endian fields. The layouts of `hello` and `outdated` must never
 * change, because they are how incompatible versions recognise each other.
 */

/** Bump on every change after which an old client no longer understands the server. */
export const PROTOCOL_VERSION = 45;

/** The WebSocket close code for a connection without a valid login session. */
export const CLOSE_LOGGED_OUT = 4401;
/** The close code for playing a character that the account does not have. */
export const CLOSE_NO_CHARACTER = 4404;
/** The close code for a game that the same account continued in another window. */
export const CLOSE_REPLACED = 4409;
/** The close code a client uses when the connection went silent and it is about to open another. */
export const CLOSE_RECONNECTING = 4000;

/** Positions, ranges and speeds travel as 1/64 of a tile, so maps can be up to 1024 tiles wide. */
const POSITION_STEPS = 64;
const DIRECTION_STEPS = 127;
/** Angles travel as 1/65536 of a turn. */
const ANGLE_STEPS = 65_536;
const HEALTH_STEPS = 255;
const ENTITY_BYTES = 10;
const ENTERED_BYTES = 10;
const SNAPSHOT_BYTES = 41;
const FIRED_BYTES = 21;
const DROP_BYTES = 8;
const EFFECT_BYTES = 14;
const PORTAL_BYTES = 10;
const TILE_BYTES = 5;
/** Added to the ticks of a teleport that leads to another player. */
const FOLLOWS = 0x80;
const STATUS_BYTES = 21;
const WAVE_BYTES = 4;
const OVERFLOW_BYTES = 5;
/** In place of the number of a special when an effect has none. */
const NO_SPECIAL = 255;
/** In place of a curse when a way down has none. */
const NO_CURSE = 255;
/** In place of the kind of a monster when none is to blame. */
const NO_KILLER = 255;
/** In place of the number of a dye when someone wears none. */
const NO_DYE = 255;
const MAX_POSITION = 0xffff / POSITION_STEPS;

/** What the player wants to do. The server decides what happens. */
export type ClientMessage =
  | { t: 'hello'; version: number }
  /** Enter the game world as this character of the account. */
  | { t: 'join'; character: number }
  /**
   * Walk for one tick in this direction. Each axis is -1 to 1, y points down. Sent 20 times per
   * second while walking and not at all while standing.
   */
  | { t: 'move'; x: number; y: number }
  /** Shoot in this direction, in radians, from where the `move` messages so far lead. */
  | { t: 'shoot'; angle: number }
  /** Use the class item, aimed at this spot. Not all items need one. */
  | { t: 'useItem'; x: number; y: number }
  /** Drink a potion. */
  | { t: 'drink'; potion: PotionKind }
  /** Whether to send this player the projectiles of other players. Off until asked for. */
  | { t: 'showProjectiles'; show: boolean }
  /**
   * The answer to every `entered`. The server ignores whatever the player did before it, because
   * that was meant for the previous place.
   */
  | { t: 'arrived' }
  /** Go through the well next to the player, or touch what stands there, see `Secret`. */
  | { t: 'interact' }
  /** Start charging the teleport to town. */
  | { t: 'teleport' }
  /** Start charging the teleport to this player. Works only in the Outlands and not in a fight. */
  | { t: 'follow'; player: number }
  /**
   * Put an item from the ground in the backpack. The server answers this and the next three with
   * `inventory`, and until then ignores any other of them.
   */
  | { t: 'pickUp'; drop: number }
  /**
   * Put an item from the ground in this position, equipped or in the backpack. Whatever is there
   * takes its place on the ground.
   */
  | { t: 'swapDrop'; drop: number; position: number }
  /**
   * Move an item between two positions and swap it with whatever is there. See `ITEM_KINDS`. The
   * positions of the chest, from `POSITIONS` on, only work in the vault.
   */
  | { t: 'moveItem'; from: number; to: number }
  /** Put the item from this position on the ground. */
  | { t: 'dropItem'; position: number }
  /**
   * Drink the elixir from this position of the backpack. Answered with `inventory` too, and with
   * `elixirs` when it worked.
   */
  | { t: 'drinkElixir'; position: number }
  /** Invite this player to the party. Works only in town. */
  | { t: 'invite'; player: number }
  /** Join the party of the player who sent an invitation, or turn it down. */
  | { t: 'acceptInvitation'; player: number }
  | { t: 'declineInvitation'; player: number }
  | { t: 'leaveParty' }
  /** Collect the reward for a mission, by its place in `quests`. Works only next to the reeve. */
  | { t: 'claimQuest'; quest: number }
  /** Buy something, by its place in `WARES`. Works only next to whoever sells it. */
  | { t: 'buy'; ware: number }
  /** Put on a dye that the account owns, or the usual colours. Works only by the stall with dyes. */
  | { t: 'wear'; dye: Dye | null }
  /** Only from admins, see `ADMIN_ORDERS`. Closes the connection of anyone else. */
  | { t: 'admin'; order: AdminOrder; value: number };

/** The names of monsters are also the names of their sprites. */
export const Kind = {
  player: 0,
  drowner: 1,
  ghoul: 2,
  raven: 3,
  scarecrow: 4,
  wolf: 5,
  toadstool: 6,
  leshy: 7,
  borovoy: 8,
  kikimora: 9,
  wisp: 10,
  toad: 11,
  vodyanoy: 12,
  striga: 13,
  'noon-witch': 14,
  'ember-skull': 15,
  zmey: 16,
  bies: 17,
  mora: 18,
  likho: 19,
  koshchei: 20,
  'great-ghoul': 21,
  'lesser-ghoul': 22,
  'great-wolf': 23,
  'lesser-wolf': 24,
  'great-toad': 25,
  'lesser-toad': 26,
  'great-ember-skull': 27,
  'lesser-ember-skull': 28,
  'great-bies': 29,
  'great-mora': 30,
  upir: 31,
  werewolf: 32,
  'bog-hag': 33,
  'ash-smith': 34,
  'bone-priest': 35,
  'drowner-king': 36,
  'striga-mother': 37,
  'lesser-striga': 38,
  'well-bies': 39,
  'great-likho': 40,
  'drowned-knight': 41,
  leech: 42,
  rusalka: 43,
  catfish: 44,
  bat: 45,
  strix: 46,
  thrall: 47,
  'elder-striga': 48,
  imp: 49,
  hellhound: 50,
  'cursed-digger': 51,
  'chained-bies': 52,
  // The dungeons from the Harvest Barn to the Deathless Treasury, see `DUNGEONS`: for each three
  // regular monsters, an elite and a boss.
  'straw-doll': 60,
  'barn-rat': 61,
  'rotten-pumpkin': 62,
  thresher: 63,
  'straw-king': 64,
  'grave-worm': 65,
  gnawer: 66,
  'bone-hound': 67,
  'corpse-eater': 68,
  'grave-glutton': 69,
  sporeling: 70,
  puffball: 71,
  'rot-beetle': 72,
  'mould-knight': 73,
  'amanita-queen': 74,
  'root-crawler': 75,
  'acorn-sprite': 76,
  'bark-wolf': 77,
  'thorn-stag': 78,
  'elder-oak': 79,
  'spindle-spider': 80,
  cocoon: 81,
  spinner: 82,
  'web-widow': 83,
  'great-weaver': 84,
  'lost-soul': 85,
  'bog-pilgrim': 86,
  'fen-moth': 87,
  ferryman: 88,
  'lantern-keeper': 89,
  'wheat-wraith': 90,
  locust: 91,
  'burnt-reaper': 92,
  'dusk-witch': 93,
  'lady-midday': 94,
  whelp: 95,
  salamander: 96,
  'charred-knight': 97,
  wyvern: 98,
  'zmey-gorynych': 99,
  sleepwalker: 100,
  'night-hand': 101,
  'dream-eater': 102,
  'night-mare': 103,
  'dream-mother': 104,
  'deathless-guard': 105,
  'grave-hare': 106,
  'iron-duck': 107,
  mimic: 108,
  'deathless-king': 109,
  /** The miniboss of the wells that overflow. */
  studnik: 120,
  firebird: 53,
  chernobog: 54,
  treasurer: 121,
} as const;
export type Kind = (typeof Kind)[keyof typeof Kind];

/** An object in an instance. The position is the point under its feet, in tiles. */
export interface EntityState {
  id: number;
  kind: Kind;
  x: number;
  y: number;
  /**
   * The part of the full HP that is left, 0 to 1. Always 1 for players, whose HP is secret. The dead
   * are not sent, so a monster with 0 is one that gets away.
   */
  health: number;
  /** Only players have one. */
  class?: ClassId;
}

/** An item on the ground that only this player sees. Those on the same spot share a bag. */
export interface DropState extends Vector {
  id: number;
  /** The ID in `ITEMS`, or that of an elixir or a potion. */
  item: string;
}

/** A class item at work. */
export interface EffectState {
  id: number;
  /** Whose item it is, which says what it looks like. */
  class: ClassId;
  /** What a rare or collector item adds, which changes the look. Allies of a horn have none. */
  special: SpecialId | null;
  /** The player it surrounds, or who used it when it stays on a spot. */
  player: number;
  /** Where it began. */
  x: number;
  y: number;
}

/** What a tile of the map is from now on. */
export interface TileChange extends Vector {
  tile: Tile;
}

export interface NamedPlayer {
  id: number;
  name: string;
}

/** Another player in the party. Their HP is secret here too. */
export interface PartyMember extends NamedPlayer {
  location: Location;
  /** Whether they are in the same copy of the location. Only then the position means anything. */
  isHere: boolean;
  x: number;
  y: number;
}

/** Where another player in the same copy of the Outlands is. */
export interface Whereabouts {
  id: number;
  x: number;
  y: number;
  level: number;
}

/** How the player died and what it cost. */
export interface Death {
  /** Null when it was not a monster but deep water. */
  killer: { kind: MonsterKind; level: number } | null;
  lost: Losses;
  /** What is left. */
  left: Losses;
  /** Who waits for revenge now, if the killer does. */
  nemesis: Pick<Nemesis, 'name' | 'kills'> | null;
}

/** A boss in its rite or spent after one, see `Rite`. */
export interface RiteState {
  /** The ID of the boss. */
  boss: number;
  /** The index of the phase that the rite belongs to. */
  phase: number;
  /** Whether nobody can hurt the boss. Otherwise it is spent and takes more damage. */
  isWarded: boolean;
  /** Ticks until that is over. */
  left: number;
}

/** The state after one server tick. */
/** What a player should know before going farther down, or up. */
export interface DescentState {
  depth: number;
  /** Everything that works on this level. */
  curses: readonly CurseId[];
  /** Whether the boss is dead, so that there is a way down and the reward can be taken away. */
  isCleared: boolean;
  /** The portals that lead down and what each adds to the curses, if anything is left to add. */
  ways: { portal: number; curse: CurseId | null }[];
  /** The IDs of what the player gets on the way out. Dying or leaving too early costs half of it. */
  reward: readonly string[];
}

export interface Snapshot {
  t: 'snapshot';
  tick: number;
  /** How many of the player's `move` messages in this instance are already included. */
  steps: number;
  /** The player's own position, exact so that the client can continue from it. */
  x: number;
  y: number;
  level: number;
  /** Towards the next level. */
  xp: number;
  /** Whole numbers. Only the dead have 0. */
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  /** How many the player carries. */
  healthPotions: number;
  manaPotions: number;
  /** The multiplier on the chances of rare items, in whole percent. */
  luck: number;
  /** Ticks until the teleport, or 0 when it is not charging. */
  teleport: number;
  /** Whether it leads to another player and not to town. */
  follows: boolean;
  /** Everything near the player, who is also here. Whatever is missing is gone or out of sight. */
  entities: EntityState[];
}

export type ServerMessage =
  | { t: 'outdated' }
  | { t: 'online'; count: number }
  /**
   * The player is now in this instance and controls the entity `self`. Sent on joining and after
   * every journey. See `TileMap`.
   */
  | {
      t: 'entered';
      self: number;
      class: ClassId;
      location: Location;
      width: number;
      height: number;
      tiles: Uint8Array;
    }
  /**
   * The player has died. Sent before `entered` of the place where the dead go, and again after a
   * reconnection until the client has answered that with `arrived`.
   */
  | ({ t: 'died' } & Death)
  /**
   * A projectile of a monster or another player started flying at this tick. The client replays
   * the flight and only the server knows what it hits. The player's own are never sent.
   */
  | { t: 'fired'; tick: number; shooter: number; shot: Shot }
  /** Everything that this monster has fired and that still flies is gone. */
  | { t: 'disarmed'; shooter: number }
  /**
   * These monsters begin to show that they are about to attack, and those are stopped before they
   * could. An attack itself ends its warning. Only for the eye.
   */
  | { t: 'windup'; started: number[]; stopped: number[] }
  /** The player has just hurt these monsters, with a weapon or a class item. Only for the eye. */
  | { t: 'struck'; monsters: number[] }
  /**
   * Everything the player carries and everything in the chest of its account, as IDs in `ITEMS`
   * or of elixirs. Sent on entering and after every change.
   */
  | { t: 'inventory'; items: { position: number; item: string }[] }
  /** How many elixirs the player has drunk. Sent like `inventory`. */
  | { t: 'elixirs'; elixirs: Elixirs }
  /** The daily missions of the player. Sent like `inventory`. */
  | { t: 'quests'; quests: readonly QuestState[] }
  /** How many coins the account has. Sent like `inventory`. */
  | { t: 'coins'; coins: number }
  /** What the account has bought once and for all, as IDs in `WARES`. Sent like `inventory`. */
  | { t: 'unlocks'; unlocks: readonly string[] }
  /** Everything that lies on the ground for this player. Sent like `inventory`. */
  | { t: 'drops'; drops: DropState[] }
  /**
   * The nemesis that waits for the player in the Outlands, and all those near the player. Sent like
   * `inventory`. It becomes null only through revenge.
   */
  | { t: 'nemesis'; own: Nemesis | null; near: CrownedState[] }
  /** All open portals near the player. Sent only when that changes. */
  | { t: 'portals'; portals: PortalState[] }
  /**
   * How deep the player is below a dungeon that has levels below it. Sent on entering and after
   * every change.
   */
  | ({ t: 'descent' } & DescentState)
  /**
   * The tiles of all chests in lairs that are open. The others are closed. Sent only when that
   * changes, and after `entered` if any is open.
   */
  | { t: 'chests'; open: Vector[] }
  /** Tiles that have changed since `entered`, such as the gate of an arena or a flooded floor. */
  | { t: 'tiles'; tiles: TileChange[] }
  /**
   * The nearest well that overflows, or null without one. Sent when it reaches another stage, and
   * when the player comes near or goes away.
   */
  | { t: 'overflow'; well: OverflowState | null }
  /** All effects near the player. Sent only when an effect appears or ends. */
  | { t: 'effects'; effects: EffectState[] }
  /** A wave spreads from here right now, see `WAVE`. */
  | { t: 'wave'; x: number; y: number }
  /** What a special does to these monsters right now, by where they stand. Only for the eye. */
  | { t: 'strikes'; special: SpecialId; spots: Vector[] }
  /**
   * The class item of a player does this here right now. `spots` is where a blade
   * ends, the stunned monsters, where each hurled stone lands, where a blink began, or the monsters
   * that thorns hurt. Only for the eye.
   */
  | { t: 'feat'; feat: Feat; player: number; x: number; y: number; spots: Vector[] }
  /** What class items do to the player. Sent only when that changes, and for every use. */
  | {
      t: 'status';
      /** Ticks until the effect of the player's own item ends. */
      active: number;
      /** Ticks until the item can be used again, maybe before the effect ends. */
      cooldown: number;
      /** Multipliers of the player's stats, exact because the client predicts with them. */
      speed: number;
      fireRate: number;
      /** Whether the item changes the next attack, see `fanOf`. */
      fans: boolean;
    }
  /** The boss here begins a rite, is spent, or fights again. Sent only when that changes. */
  | { t: 'rite'; rite: RiteState | null }
  /** Everything that ails the player and for how many ticks. Sent only when one comes or ends. */
  | { t: 'afflictions'; afflictions: { id: Affliction; left: number }[] }
  /** Everyone in the instance, including the player. Sent whenever someone comes, goes or changes clothes. */
  | { t: 'players'; players: (NamedPlayer & { dye: Dye | null })[] }
  /**
   * The rest of the player's party, who invites the player, and the IDs of those the player has
   * invited. Sent a few times per second while there is any of that, and once when it is over.
   */
  | { t: 'party'; members: PartyMember[]; invitations: NamedPlayer[]; invited: number[] }
  /**
   * Everyone else alive in this copy of the Outlands, for the map. Sent twice per second, and only
   * there. The teleport to them does not work in a fight, nor for `pause` more ticks.
   */
  | { t: 'whereabouts'; players: Whereabouts[]; pause: number; isFighting: boolean }
  /** The player is an admin. Sent on entering and after every change, and to nobody else. */
  | { t: 'admin'; isImmortal: boolean }
  | Snapshot;

const CLIENT = {
  hello: 1,
  join: 2,
  move: 3,
  shoot: 4,
  showProjectiles: 5,
  arrived: 6,
  interact: 7,
  teleport: 8,
  useItem: 9,
  pickUp: 10,
  moveItem: 11,
  dropItem: 12,
  invite: 13,
  acceptInvitation: 14,
  declineInvitation: 15,
  leaveParty: 16,
  drink: 17,
  drinkElixir: 18,
  swapDrop: 19,
  claimQuest: 30,
  buy: 44,
  wear: 45,
  follow: 46,
  admin: 60,
} as const;
const CLIENT_PAYLOAD = {
  hello: 2,
  join: 4,
  move: 2,
  shoot: 2,
  showProjectiles: 1,
  arrived: 0,
  interact: 0,
  teleport: 0,
  useItem: 4,
  pickUp: 4,
  moveItem: 2,
  dropItem: 1,
  invite: 4,
  acceptInvitation: 4,
  declineInvitation: 4,
  leaveParty: 0,
  drink: 1,
  drinkElixir: 1,
  swapDrop: 5,
  claimQuest: 1,
  buy: 1,
  wear: 1,
  follow: 4,
  admin: 3,
} as const;
const SERVER = {
  outdated: 1,
  online: 2,
  entered: 3,
  snapshot: 4,
  fired: 5,
  struck: 19,
  effects: 6,
  status: 7,
  inventory: 8,
  drops: 9,
  players: 10,
  party: 11,
  portals: 12,
  chests: 13,
  tiles: 14,
  wave: 15,
  died: 16,
  elixirs: 17,
  quests: 30,
  strikes: 18,
  feat: 20,
  coins: 31,
  overflow: 40,
  descent: 43,
  nemesis: 41,
  unlocks: 44,
  rite: 50,
  afflictions: 51,
  disarmed: 52,
  windup: 54,
  whereabouts: 53,
  admin: 60,
} as const;

const packDye = (dye: Dye | null) => (dye ? DYES.indexOf(dye) : NO_DYE);
const unpackDye = (index: number) => DYES[index] ?? null;

function frame(type: number, payloadBytes = 0) {
  const view = new DataView(new ArrayBuffer(1 + payloadBytes));
  view.setUint8(0, type);
  return view;
}

/** Any angle to a whole number of steps within one turn. */
const packAngle = (angle: number) => Math.round((angle / (2 * Math.PI)) * ANGLE_STEPS) & 0xffff;
const unpackAngle = (steps: number) => (steps / ANGLE_STEPS) * 2 * Math.PI;

/** The mouse can point outside the map, where there are no positions. */
const packPosition = (tiles: number) =>
  Math.round(Math.min(MAX_POSITION, Math.max(0, tiles)) * POSITION_STEPS);

const packClass = (classId: ClassId) => CLASSES.findIndex(({ id }) => id === classId);
const unpackClass = (index: number) => (CLASSES[index] ?? CLASSES[0]).id;

/** A list of records with a fixed part and the ID of an item, which has one byte per character. */
function packItems<T extends { item: string }>(
  type: number,
  records: T[],
  fixedBytes: number,
  write: (view: DataView, at: number, record: T) => void,
) {
  const size = records.reduce((sum, { item }) => sum + fixedBytes + 1 + item.length, 0);
  const view = frame(type, size);
  let at = 1;
  for (const record of records) {
    write(view, at, record);
    at += fixedBytes;
    view.setUint8(at++, record.item.length);
    for (const character of record.item) view.setUint8(at++, character.charCodeAt(0));
  }
  return view;
}

function unpackItems<T>(view: DataView, fixedBytes: number, read: (at: number) => T) {
  const records: (T & { item: string })[] = [];
  for (let at = 1; at < view.byteLength;) {
    const fixed = read(at);
    at += fixedBytes;
    const end = at + 1 + view.getUint8(at);
    let item = '';
    while (++at < end) item += String.fromCharCode(view.getUint8(at));
    records.push({ ...fixed, item });
  }
  return records;
}

/** Collects the bytes of a message whose length is not known in advance. */
class Writer {
  private readonly bytes: number[] = [];

  u8(value: number) {
    this.bytes.push(value & 0xff);
  }
  u16(value: number) {
    this.u8(value >> 8);
    this.u8(value);
  }
  u32(value: number) {
    this.u16(value >>> 16);
    this.u16(value);
  }
  f64(value: number) {
    const view = new DataView(new ArrayBuffer(8));
    view.setFloat64(0, value);
    this.bytes.push(...new Uint8Array(view.buffer));
  }
  /** Only ASCII characters. */
  text(value: string) {
    this.u8(value.length);
    for (let i = 0; i < value.length; i++) this.u8(value.charCodeAt(i));
  }
  /** Names of characters have only ASCII characters, see `checkCharacterName`. */
  player({ id, name }: NamedPlayer) {
    this.u32(id);
    this.text(name);
  }
  list<T>(items: readonly T[], write: (item: T) => void) {
    this.u8(items.length);
    items.forEach(write);
  }
  frame(type: number) {
    const view = frame(type, this.bytes.length);
    new Uint8Array(view.buffer).set(this.bytes, 1);
    return view;
  }
}

/** Reads what `Writer` wrote. */
class Reader {
  private at = 1;
  constructor(private readonly view: DataView) {}

  u8 = () => this.view.getUint8(this.at++);
  u16 = () => this.view.getUint16((this.at += 2) - 2);
  u32 = () => this.view.getUint32((this.at += 4) - 4);
  f64 = () => this.view.getFloat64((this.at += 8) - 8);
  text = () => String.fromCharCode(...Array.from({ length: this.u8() }, this.u8));
  player = (): NamedPlayer => ({ id: this.u32(), name: this.text() });
  list = <T>(read: () => T): T[] => Array.from({ length: this.u8() }, read);
}

const viewOf = (data: Uint8Array) => new DataView(data.buffer, data.byteOffset, data.byteLength);

/**
 * Shortens a map by writing each run of equal tiles as its length and the tile. The Outlands are
 * mostly bare ground, so this makes them several times smaller.
 */
function packTiles(tiles: Uint8Array) {
  const packed: number[] = [];
  for (let from = 0, to = 0; from < tiles.length; from = to) {
    while (to < tiles.length && to - from < 255 && tiles[to] === tiles[from]) to++;
    packed.push(to - from, tiles[from] ?? 0);
  }
  return packed;
}

function unpackTiles(packed: Uint8Array, size: number) {
  const tiles = new Uint8Array(size);
  for (let i = 0, at = 0; i < packed.length; i += 2) {
    const length = packed[i] ?? 0;
    tiles.fill(packed[i + 1] ?? 0, at, (at += length));
  }
  return tiles;
}

/**
 * The direction that the server gets when this one is sent. The client predicts its steps with it,
 * because only the same direction leads to the same place.
 */
export const sentDirection = ({ x, y }: Vector): Vector => ({
  x: Math.round(x * DIRECTION_STEPS) / DIRECTION_STEPS,
  y: Math.round(y * DIRECTION_STEPS) / DIRECTION_STEPS,
});

export function encodeClientMessage(message: ClientMessage): Uint8Array<ArrayBuffer> {
  const view = frame(CLIENT[message.t], CLIENT_PAYLOAD[message.t]);
  if (message.t === 'join') view.setUint32(1, message.character);
  if (message.t === 'hello') view.setUint16(1, message.version);
  if (message.t === 'move') {
    view.setInt8(1, Math.round(message.x * DIRECTION_STEPS));
    view.setInt8(2, Math.round(message.y * DIRECTION_STEPS));
  }
  if (message.t === 'shoot') view.setUint16(1, packAngle(message.angle));
  if (
    message.t === 'invite' ||
    message.t === 'follow' ||
    message.t === 'acceptInvitation' ||
    message.t === 'declineInvitation'
  )
    view.setUint32(1, message.player);
  if (message.t === 'showProjectiles') view.setUint8(1, Number(message.show));
  if (message.t === 'useItem') {
    view.setUint16(1, packPosition(message.x));
    view.setUint16(3, packPosition(message.y));
  }
  if (message.t === 'drink') view.setUint8(1, POTION_KINDS.indexOf(message.potion));
  if (message.t === 'pickUp') view.setUint32(1, message.drop);
  if (message.t === 'swapDrop') {
    view.setUint32(1, message.drop);
    view.setUint8(5, message.position);
  }
  if (message.t === 'moveItem') {
    view.setUint8(1, message.from);
    view.setUint8(2, message.to);
  }
  if (message.t === 'dropItem' || message.t === 'drinkElixir') view.setUint8(1, message.position);
  if (message.t === 'claimQuest') view.setUint8(1, message.quest);
  if (message.t === 'buy') view.setUint8(1, message.ware);
  if (message.t === 'wear') view.setUint8(1, packDye(message.dye));
  if (message.t === 'admin') {
    view.setUint8(1, ADMIN_ORDERS.indexOf(message.order));
    view.setUint16(2, message.value);
  }
  return new Uint8Array(view.buffer);
}

/** Returns null for anything that is not a valid message. Never throws. */
export function decodeClientMessage(data: Uint8Array): ClientMessage | null {
  const view = viewOf(data);
  const type = data[0];
  if (type === CLIENT.hello && data.length === 3) return { t: 'hello', version: view.getUint16(1) };
  if (type === CLIENT.join && data.length === 5) return { t: 'join', character: view.getUint32(1) };
  if (type === CLIENT.move && data.length === 3) {
    const x = view.getInt8(1) / DIRECTION_STEPS;
    const y = view.getInt8(2) / DIRECTION_STEPS;
    // An int8 reaches -128, which our encoder never produces.
    return x < -1 || y < -1 ? null : { t: 'move', x, y };
  }
  if (type === CLIENT.shoot && data.length === 3)
    return { t: 'shoot', angle: unpackAngle(view.getUint16(1)) };
  if (type === CLIENT.showProjectiles && data.length === 2 && view.getUint8(1) <= 1)
    return { t: 'showProjectiles', show: view.getUint8(1) === 1 };
  if (type === CLIENT.arrived && data.length === 1) return { t: 'arrived' };
  if (type === CLIENT.interact && data.length === 1) return { t: 'interact' };
  if (type === CLIENT.teleport && data.length === 1) return { t: 'teleport' };
  if (type === CLIENT.useItem && data.length === 5)
    return {
      t: 'useItem',
      x: view.getUint16(1) / POSITION_STEPS,
      y: view.getUint16(3) / POSITION_STEPS,
    };
  if (type === CLIENT.drink && data.length === 2) {
    const potion = POTION_KINDS[view.getUint8(1)];
    return potion ? { t: 'drink', potion } : null;
  }
  if (type === CLIENT.admin && data.length === 4) {
    const order = ADMIN_ORDERS[view.getUint8(1)];
    return order ? { t: 'admin', order, value: view.getUint16(2) } : null;
  }
  if (type === CLIENT.pickUp && data.length === 5) return { t: 'pickUp', drop: view.getUint32(1) };
  if (type === CLIENT.swapDrop && data.length === 6 && view.getUint8(5) < POSITIONS)
    return { t: 'swapDrop', drop: view.getUint32(1), position: view.getUint8(5) };
  if (type === CLIENT.moveItem && data.length === 3) {
    const from = view.getUint8(1);
    const to = view.getUint8(2);
    return from < ALL_POSITIONS && to < ALL_POSITIONS ? { t: 'moveItem', from, to } : null;
  }
  if (type === CLIENT.dropItem && data.length === 2 && view.getUint8(1) < POSITIONS)
    return { t: 'dropItem', position: view.getUint8(1) };
  if (type === CLIENT.drinkElixir && data.length === 2 && view.getUint8(1) < POSITIONS)
    return { t: 'drinkElixir', position: view.getUint8(1) };
  if (type === CLIENT.follow && data.length === 5)
    return { t: 'follow', player: view.getUint32(1) };
  if (type === CLIENT.invite && data.length === 5)
    return { t: 'invite', player: view.getUint32(1) };
  if (type === CLIENT.acceptInvitation && data.length === 5)
    return { t: 'acceptInvitation', player: view.getUint32(1) };
  if (type === CLIENT.declineInvitation && data.length === 5)
    return { t: 'declineInvitation', player: view.getUint32(1) };
  if (type === CLIENT.leaveParty && data.length === 1) return { t: 'leaveParty' };
  if (type === CLIENT.claimQuest && data.length === 2)
    return { t: 'claimQuest', quest: view.getUint8(1) };
  if (type === CLIENT.buy && data.length === 2) return { t: 'buy', ware: view.getUint8(1) };
  if (type === CLIENT.wear && data.length === 2)
    return { t: 'wear', dye: unpackDye(view.getUint8(1)) };
  return null;
}

export function encodeServerMessage(message: ServerMessage): Uint8Array<ArrayBuffer> {
  const type = SERVER[message.t];
  let view: DataView<ArrayBuffer>;
  switch (message.t) {
    case 'outdated':
      view = frame(type);
      break;
    case 'online':
      view = frame(type, 2);
      view.setUint16(1, message.count);
      break;
    case 'entered': {
      const tiles = packTiles(message.tiles);
      view = frame(type, ENTERED_BYTES + tiles.length);
      view.setUint32(1, message.self);
      view.setUint16(5, message.width);
      view.setUint16(7, message.height);
      view.setUint8(9, packClass(message.class));
      view.setUint8(10, message.location);
      new Uint8Array(view.buffer).set(tiles, 1 + ENTERED_BYTES);
      break;
    }
    case 'fired': {
      const { look, motion, mirrored, piercing, hostile, x, y, angle, speed, range } = message.shot;
      const { affliction } = message.shot;
      view = frame(type, FIRED_BYTES);
      view.setUint32(1, message.tick);
      view.setUint8(5, look);
      // Bits 3 to 5 are the number of the affliction, or 0.
      view.setUint8(
        6,
        Number(piercing) |
          (Number(hostile) << 1) |
          (Number(mirrored) << 2) |
          ((affliction ? AFFLICTIONS.indexOf(affliction) + 1 : 0) << 3),
      );
      view.setUint16(7, Math.round(x * POSITION_STEPS));
      view.setUint16(9, Math.round(y * POSITION_STEPS));
      view.setUint16(11, packAngle(angle));
      view.setUint16(13, Math.round(speed * POSITION_STEPS));
      view.setUint16(15, Math.round(range * POSITION_STEPS));
      view.setUint32(17, message.shooter);
      view.setUint8(21, motion);
      break;
    }
    case 'effects':
      view = frame(type, message.effects.length * EFFECT_BYTES);
      message.effects.forEach(({ id, class: classId, special, player, x, y }, i) => {
        const at = 1 + i * EFFECT_BYTES;
        view.setUint32(at, id);
        view.setUint32(at + 4, player);
        view.setUint8(at + 8, packClass(classId));
        view.setUint16(at + 9, packPosition(x));
        view.setUint16(at + 11, packPosition(y));
        view.setUint8(at + 13, special ? SPECIAL_IDS.indexOf(special) : NO_SPECIAL);
      });
      break;
    case 'portals':
      view = frame(type, message.portals.length * PORTAL_BYTES);
      message.portals.forEach(({ id, x, y, to, isFull }, i) => {
        const at = 1 + i * PORTAL_BYTES;
        view.setUint32(at, id);
        view.setUint16(at + 4, packPosition(x));
        view.setUint16(at + 6, packPosition(y));
        view.setUint8(at + 8, to);
        view.setUint8(at + 9, Number(isFull));
      });
      break;
    case 'chests': {
      const to = new Writer();
      to.list(message.open, ({ x, y }) => {
        to.u16(x);
        to.u16(y);
      });
      view = to.frame(type);
      break;
    }
    case 'tiles':
      view = frame(type, message.tiles.length * TILE_BYTES);
      message.tiles.forEach(({ x, y, tile }, i) => {
        const at = 1 + i * TILE_BYTES;
        view.setUint16(at, x);
        view.setUint16(at + 2, y);
        view.setUint8(at + 4, tile);
      });
      break;
    case 'overflow': {
      const { well } = message;
      view = frame(type, well ? OVERFLOW_BYTES : 0);
      if (!well) break;
      view.setUint16(1, packPosition(well.x));
      view.setUint16(3, packPosition(well.y));
      view.setUint8(5, well.stage);
      break;
    }
    case 'disarmed':
      view = frame(type, 4);
      view.setUint32(1, message.shooter);
      break;
    case 'windup': {
      const to = new Writer();
      to.list(message.started, (id) => to.u32(id));
      to.list(message.stopped, (id) => to.u32(id));
      view = to.frame(type);
      break;
    }
    case 'struck':
      view = frame(type, message.monsters.length * 4);
      message.monsters.forEach((id, i) => view.setUint32(1 + 4 * i, id));
      break;
    case 'wave':
      view = frame(type, WAVE_BYTES);
      view.setUint16(1, packPosition(message.x));
      view.setUint16(3, packPosition(message.y));
      break;
    case 'strikes': {
      const to = new Writer();
      to.u8(SPECIAL_IDS.indexOf(message.special));
      to.list(message.spots, ({ x, y }) => {
        to.u16(packPosition(x));
        to.u16(packPosition(y));
      });
      view = to.frame(type);
      break;
    }
    case 'feat': {
      const to = new Writer();
      to.u8(FEATS.indexOf(message.feat));
      to.u32(message.player);
      to.u16(packPosition(message.x));
      to.u16(packPosition(message.y));
      to.list(message.spots, ({ x, y }) => {
        to.u16(packPosition(x));
        to.u16(packPosition(y));
      });
      view = to.frame(type);
      break;
    }
    case 'died': {
      const { killer, lost, left, nemesis } = message;
      const to = new Writer();
      to.u8(killer?.kind ?? NO_KILLER);
      to.u8(killer?.level ?? 0);
      to.f64(lost.points);
      to.f64(left.points);
      to.u8(lost.luck);
      to.u8(left.luck);
      to.list(nemesis ? [nemesis] : [], ({ name, kills }) => {
        to.text(name);
        to.u16(kills);
      });
      view = to.frame(type);
      break;
    }
    case 'nemesis': {
      const to = new Writer();
      to.list(message.own ? [message.own] : [], ({ name, kind, level, x, y, kills, stake }) => {
        to.text(name);
        to.u8(kind);
        to.u8(level);
        to.u16(packPosition(x));
        to.u16(packPosition(y));
        to.u16(kills);
        to.f64(stake.points);
        to.u16(stake.luck);
      });
      to.list(message.near, ({ id, name, isOwn }) => {
        to.player({ id, name });
        to.u8(Number(isOwn));
      });
      view = to.frame(type);
      break;
    }
    case 'status':
      view = frame(type, STATUS_BYTES);
      view.setUint16(1, message.active);
      view.setUint16(3, message.cooldown);
      view.setFloat64(5, message.speed);
      view.setFloat64(13, message.fireRate);
      view.setUint8(21, Number(message.fans));
      break;
    case 'inventory':
      view = packItems(type, message.items, 1, (to, at, { position }) => to.setUint8(at, position));
      break;
    case 'elixirs':
      view = frame(type, ELIXIR_STATS.length);
      ELIXIR_STATS.forEach((stat, i) => view.setUint8(1 + i, message.elixirs[stat] ?? 0));
      break;
    case 'quests': {
      const to = new Writer();
      to.list(message.quests, ({ id, count, claimed }) => {
        to.text(id);
        to.u16(count);
        to.u8(Number(claimed));
      });
      view = to.frame(type);
      break;
    }
    case 'unlocks': {
      const to = new Writer();
      to.list(
        WARES.filter(({ id }) => message.unlocks.includes(id)),
        (ware) => to.u8(WARES.indexOf(ware)),
      );
      view = to.frame(type);
      break;
    }
    case 'admin':
      view = frame(type, 1);
      view.setUint8(1, Number(message.isImmortal));
      break;
    case 'coins':
      view = frame(type, 4);
      view.setUint32(1, message.coins);
      break;
    case 'rite': {
      const to = new Writer();
      const { rite } = message;
      if (rite) {
        to.u32(rite.boss);
        to.u8(rite.phase);
        to.u8(Number(rite.isWarded));
        to.u16(rite.left);
      }
      view = to.frame(type);
      break;
    }
    case 'afflictions': {
      const to = new Writer();
      to.list(message.afflictions, ({ id, left }) => {
        to.u8(AFFLICTIONS.indexOf(id));
        to.u16(left);
      });
      view = to.frame(type);
      break;
    }
    case 'descent': {
      const to = new Writer();
      to.u8(message.depth);
      to.list(message.curses, (curse) => to.u8(CURSE_IDS.indexOf(curse)));
      to.u8(Number(message.isCleared));
      to.list(message.ways, ({ portal, curse }) => {
        to.u32(portal);
        to.u8(curse ? CURSE_IDS.indexOf(curse) : NO_CURSE);
      });
      to.list(message.reward, (id) => to.text(id));
      view = to.frame(type);
      break;
    }
    case 'drops':
      view = packItems(type, message.drops, DROP_BYTES, (to, at, { id, x, y }) => {
        to.setUint32(at, id);
        to.setUint16(at + 4, packPosition(x));
        to.setUint16(at + 6, packPosition(y));
      });
      break;
    case 'players': {
      const to = new Writer();
      to.list(message.players, (player) => {
        to.player(player);
        to.u8(packDye(player.dye));
      });
      view = to.frame(type);
      break;
    }
    case 'party': {
      const to = new Writer();
      to.list(message.members, (member) => {
        to.player(member);
        to.u8(member.location);
        to.u8(Number(member.isHere));
        to.u16(Math.round(member.x * POSITION_STEPS));
        to.u16(Math.round(member.y * POSITION_STEPS));
      });
      to.list(message.invitations, (player) => to.player(player));
      to.list(message.invited, (id) => to.u32(id));
      view = to.frame(type);
      break;
    }
    case 'whereabouts': {
      const to = new Writer();
      to.u16(message.pause);
      to.u8(Number(message.isFighting));
      to.list(message.players, ({ id, x, y, level }) => {
        to.u32(id);
        to.u16(packPosition(x));
        to.u16(packPosition(y));
        to.u8(level);
      });
      view = to.frame(type);
      break;
    }
    case 'snapshot':
      view = frame(type, SNAPSHOT_BYTES + message.entities.length * ENTITY_BYTES);
      view.setUint32(1, message.tick);
      view.setUint32(5, message.steps);
      view.setFloat64(9, message.x);
      view.setFloat64(17, message.y);
      view.setUint8(25, message.level);
      view.setUint32(26, message.xp);
      view.setUint16(30, message.hp);
      view.setUint16(32, message.maxHp);
      view.setUint8(34, message.teleport | (message.follows ? FOLLOWS : 0));
      view.setUint16(35, message.mana);
      view.setUint16(37, message.maxMana);
      view.setUint8(39, message.healthPotions);
      view.setUint8(40, message.manaPotions);
      view.setUint8(41, message.luck);
      message.entities.forEach(({ id, kind, x, y, health, class: classId }, i) => {
        const at = 1 + SNAPSHOT_BYTES + i * ENTITY_BYTES;
        view.setUint32(at, id);
        view.setUint16(at + 4, Math.round(x * POSITION_STEPS));
        view.setUint16(at + 6, Math.round(y * POSITION_STEPS));
        view.setUint8(at + 8, kind);
        // The HP of players is secret, so their class takes its place. The HP of monsters is
        // rounded up, so that only the dead have none.
        view.setUint8(at + 9, classId ? packClass(classId) : Math.ceil(health * HEALTH_STEPS));
      });
  }
  return new Uint8Array(view.buffer);
}

/** Throws on malformed data, which from our own server is a bug. */
export function decodeServerMessage(data: Uint8Array): ServerMessage {
  const view = viewOf(data);
  const type = view.getUint8(0);
  switch (type) {
    case SERVER.outdated:
      return { t: 'outdated' };
    case SERVER.online:
      return { t: 'online', count: view.getUint16(1) };
    case SERVER.entered:
      return {
        t: 'entered',
        self: view.getUint32(1),
        class: unpackClass(view.getUint8(9)),
        width: view.getUint16(5),
        height: view.getUint16(7),
        location: view.getUint8(10) as Location,
        tiles: unpackTiles(data.subarray(1 + ENTERED_BYTES), view.getUint16(5) * view.getUint16(7)),
      };
    case SERVER.fired: {
      const affliction = AFFLICTIONS[((view.getUint8(6) >> 3) & 7) - 1];
      return {
        t: 'fired',
        tick: view.getUint32(1),
        shooter: view.getUint32(17),
        shot: {
          look: view.getUint8(5) as Look,
          motion: view.getUint8(21) as Motion,
          mirrored: (view.getUint8(6) & 4) !== 0,
          piercing: (view.getUint8(6) & 1) !== 0,
          hostile: (view.getUint8(6) & 2) !== 0,
          x: view.getUint16(7) / POSITION_STEPS,
          y: view.getUint16(9) / POSITION_STEPS,
          angle: unpackAngle(view.getUint16(11)),
          speed: view.getUint16(13) / POSITION_STEPS,
          range: view.getUint16(15) / POSITION_STEPS,
          ...(affliction && { affliction }),
        },
      };
    }
    case SERVER.effects: {
      const effects: EffectState[] = [];
      for (let at = 1; at < data.length; at += EFFECT_BYTES)
        effects.push({
          id: view.getUint32(at),
          player: view.getUint32(at + 4),
          class: unpackClass(view.getUint8(at + 8)),
          x: view.getUint16(at + 9) / POSITION_STEPS,
          y: view.getUint16(at + 11) / POSITION_STEPS,
          special: SPECIAL_IDS[view.getUint8(at + 13)] ?? null,
        });
      return { t: 'effects', effects };
    }
    case SERVER.portals: {
      const portals: PortalState[] = [];
      for (let at = 1; at < data.length; at += PORTAL_BYTES)
        portals.push({
          id: view.getUint32(at),
          x: view.getUint16(at + 4) / POSITION_STEPS,
          y: view.getUint16(at + 6) / POSITION_STEPS,
          to: view.getUint8(at + 8) as Location,
          isFull: view.getUint8(at + 9) === 1,
        });
      return { t: 'portals', portals };
    }
    case SERVER.chests: {
      const from = new Reader(view);
      return { t: 'chests', open: from.list(() => ({ x: from.u16(), y: from.u16() })) };
    }
    case SERVER.tiles: {
      const tiles: TileChange[] = [];
      for (let at = 1; at < data.length; at += TILE_BYTES)
        tiles.push({
          x: view.getUint16(at),
          y: view.getUint16(at + 2),
          tile: view.getUint8(at + 4) as Tile,
        });
      return { t: 'tiles', tiles };
    }
    case SERVER.disarmed:
      return { t: 'disarmed', shooter: view.getUint32(1) };
    case SERVER.windup: {
      const from = new Reader(view);
      return { t: 'windup', started: from.list(from.u32), stopped: from.list(from.u32) };
    }
    case SERVER.struck: {
      const monsters: number[] = [];
      for (let at = 1; at < data.length; at += 4) monsters.push(view.getUint32(at));
      return { t: 'struck', monsters };
    }
    case SERVER.wave:
      return {
        t: 'wave',
        x: view.getUint16(1) / POSITION_STEPS,
        y: view.getUint16(3) / POSITION_STEPS,
      };
    case SERVER.overflow: {
      if (data.length === 1) return { t: 'overflow', well: null };
      const x = view.getUint16(1) / POSITION_STEPS;
      const y = view.getUint16(3) / POSITION_STEPS;
      return { t: 'overflow', well: { x, y, stage: view.getUint8(5) as OverflowStage } };
    }
    case SERVER.strikes: {
      const from = new Reader(view);
      return {
        t: 'strikes',
        special: SPECIAL_IDS[from.u8()] ?? 'hounds',
        spots: from.list(() => ({
          x: from.u16() / POSITION_STEPS,
          y: from.u16() / POSITION_STEPS,
        })),
      };
    }
    case SERVER.feat: {
      const from = new Reader(view);
      const spot = () => ({ x: from.u16() / POSITION_STEPS, y: from.u16() / POSITION_STEPS });
      return {
        t: 'feat',
        feat: FEATS[from.u8()] ?? 'blast',
        player: from.u32(),
        ...spot(),
        spots: from.list(spot),
      };
    }
    case SERVER.died: {
      const from = new Reader(view);
      const kind = from.u8();
      const level = from.u8();
      const [lostPoints, leftPoints] = [from.f64(), from.f64()];
      const [lostLuck, leftLuck] = [from.u8(), from.u8()];
      const [nemesis = null] = from.list(() => ({ name: from.text(), kills: from.u16() }));
      return {
        t: 'died',
        killer: kind === NO_KILLER ? null : { kind: kind as MonsterKind, level },
        lost: { points: lostPoints, luck: lostLuck },
        left: { points: leftPoints, luck: leftLuck },
        nemesis,
      };
    }
    case SERVER.nemesis: {
      const from = new Reader(view);
      const [own = null] = from.list(() => ({
        name: from.text(),
        kind: from.u8() as MonsterKind,
        level: from.u8(),
        x: from.u16() / POSITION_STEPS,
        y: from.u16() / POSITION_STEPS,
        kills: from.u16(),
        stake: { points: from.f64(), luck: from.u16() },
      }));
      return {
        t: 'nemesis',
        own,
        near: from.list(() => ({ ...from.player(), isOwn: from.u8() === 1 })),
      };
    }
    case SERVER.status:
      return {
        t: 'status',
        active: view.getUint16(1),
        cooldown: view.getUint16(3),
        speed: view.getFloat64(5),
        fireRate: view.getFloat64(13),
        fans: view.getUint8(21) === 1,
      };
    case SERVER.inventory:
      return {
        t: 'inventory',
        items: unpackItems(view, 1, (at) => ({ position: view.getUint8(at) })),
      };
    case SERVER.quests: {
      const from = new Reader(view);
      const quests = from.list(() => ({
        id: from.text(),
        count: from.u16(),
        claimed: from.u8() === 1,
      }));
      return { t: 'quests', quests };
    }
    case SERVER.elixirs:
      return {
        t: 'elixirs',
        elixirs: Object.fromEntries(ELIXIR_STATS.map((stat, i) => [stat, view.getUint8(1 + i)])),
      };
    case SERVER.unlocks: {
      const from = new Reader(view);
      return { t: 'unlocks', unlocks: from.list(() => WARES[from.u8()]?.id ?? '') };
    }
    case SERVER.admin:
      return { t: 'admin', isImmortal: view.getUint8(1) === 1 };
    case SERVER.coins:
      return { t: 'coins', coins: view.getUint32(1) };
    case SERVER.rite: {
      if (data.length === 1) return { t: 'rite', rite: null };
      const from = new Reader(view);
      const rite = {
        boss: from.u32(),
        phase: from.u8(),
        isWarded: from.u8() === 1,
        left: from.u16(),
      };
      return { t: 'rite', rite };
    }
    case SERVER.afflictions: {
      const from = new Reader(view);
      return {
        t: 'afflictions',
        afflictions: from.list(() => ({ id: AFFLICTIONS[from.u8()] ?? 'chill', left: from.u16() })),
      };
    }
    case SERVER.descent: {
      const from = new Reader(view);
      return {
        t: 'descent',
        depth: from.u8(),
        curses: from.list(() => CURSE_IDS[from.u8()] ?? CURSE_IDS[0]),
        isCleared: from.u8() === 1,
        ways: from.list(() => ({ portal: from.u32(), curse: CURSE_IDS[from.u8()] ?? null })),
        reward: from.list(from.text),
      };
    }
    case SERVER.drops:
      return {
        t: 'drops',
        drops: unpackItems(view, DROP_BYTES, (at) => ({
          id: view.getUint32(at),
          x: view.getUint16(at + 4) / POSITION_STEPS,
          y: view.getUint16(at + 6) / POSITION_STEPS,
        })),
      };
    case SERVER.players: {
      const from = new Reader(view);
      return {
        t: 'players',
        players: from.list(() => ({ ...from.player(), dye: unpackDye(from.u8()) })),
      };
    }
    case SERVER.party: {
      const from = new Reader(view);
      return {
        t: 'party',
        members: from.list(() => ({
          ...from.player(),
          location: from.u8() as Location,
          isHere: from.u8() === 1,
          x: from.u16() / POSITION_STEPS,
          y: from.u16() / POSITION_STEPS,
        })),
        invitations: from.list(from.player),
        invited: from.list(from.u32),
      };
    }
    case SERVER.whereabouts: {
      const from = new Reader(view);
      return {
        t: 'whereabouts',
        pause: from.u16(),
        isFighting: from.u8() === 1,
        players: from.list(() => ({
          id: from.u32(),
          x: from.u16() / POSITION_STEPS,
          y: from.u16() / POSITION_STEPS,
          level: from.u8(),
        })),
      };
    }
    case SERVER.snapshot: {
      const entities: EntityState[] = [];
      for (let at = 1 + SNAPSHOT_BYTES; at < data.length; at += ENTITY_BYTES) {
        const kind = view.getUint8(at + 8) as Kind;
        const last = view.getUint8(at + 9);
        entities.push({
          id: view.getUint32(at),
          x: view.getUint16(at + 4) / POSITION_STEPS,
          y: view.getUint16(at + 6) / POSITION_STEPS,
          kind,
          ...(kind === Kind.player
            ? { health: 1, class: unpackClass(last) }
            : { health: last / HEALTH_STEPS }),
        });
      }
      return {
        t: 'snapshot',
        tick: view.getUint32(1),
        steps: view.getUint32(5),
        x: view.getFloat64(9),
        y: view.getFloat64(17),
        level: view.getUint8(25),
        xp: view.getUint32(26),
        hp: view.getUint16(30),
        maxHp: view.getUint16(32),
        teleport: view.getUint8(34) & ~FOLLOWS,
        follows: (view.getUint8(34) & FOLLOWS) !== 0,
        mana: view.getUint16(35),
        maxMana: view.getUint16(37),
        healthPotions: view.getUint8(39),
        manaPotions: view.getUint8(40),
        luck: view.getUint8(41),
        entities,
      };
    }
    default:
      throw new Error(`Unknown server message type ${type}`);
  }
}
