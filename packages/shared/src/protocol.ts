/**
 * Binary protocol between the client and the server. Every WebSocket message is one frame:
 * a type byte followed by big-endian fields. The layouts of `hello` and `outdated` must never
 * change, because they are how incompatible versions recognise each other.
 */

/** Bump on every change after which an old client no longer understands the server. */
export const PROTOCOL_VERSION = 5;

/** The WebSocket close code for a connection without a valid login session. */
export const CLOSE_LOGGED_OUT = 4401;
/** The close code for playing a character that the account does not have. */
export const CLOSE_NO_CHARACTER = 4404;

/** Positions travel as 1/64 of a tile, so maps can be up to 1024 tiles wide. */
const POSITION_STEPS = 64;
const DIRECTION_STEPS = 127;
const ENTITY_BYTES = 8;
const ENTERED_BYTES = 8;
const SNAPSHOT_BYTES = 24;

/** What the player wants to do. The server decides what happens. */
export type ClientMessage =
  | { t: 'hello'; version: number }
  /** Enter the game world as this character of the account. */
  | { t: 'join'; character: number }
  /**
   * Walk for one tick in this direction. Each axis is -1 to 1, y points down. Sent 20 times per
   * second while walking and not at all while standing.
   */
  | { t: 'move'; x: number; y: number };

/** An object in an instance. The position is the point under its feet, in tiles. */
export interface EntityState {
  id: number;
  x: number;
  y: number;
}

/** The state after one server tick. */
export interface Snapshot {
  t: 'snapshot';
  tick: number;
  /** How many of the player's `move` messages in this instance are already included. */
  steps: number;
  /** The player's own position, exact so that the client can continue from it. */
  x: number;
  y: number;
  /** Everything near the player, who is also here. Whatever is missing is gone or out of sight. */
  entities: EntityState[];
}

export type ServerMessage =
  | { t: 'outdated' }
  | { t: 'online'; count: number }
  /** The player is now in this instance and controls the entity `self`. See `TileMap`. */
  | { t: 'entered'; self: number; width: number; height: number; tiles: Uint8Array }
  | Snapshot;

const CLIENT = { hello: 1, join: 2, move: 3 } as const;
const SERVER = { outdated: 1, online: 2, entered: 3, snapshot: 4 } as const;

function frame(type: number, payloadBytes = 0) {
  const view = new DataView(new ArrayBuffer(1 + payloadBytes));
  view.setUint8(0, type);
  return view;
}

const viewOf = (data: Uint8Array) => new DataView(data.buffer, data.byteOffset, data.byteLength);

export function encodeClientMessage(message: ClientMessage): Uint8Array<ArrayBuffer> {
  const view = frame(CLIENT[message.t], message.t === 'join' ? 4 : 2);
  if (message.t === 'join') view.setUint32(1, message.character);
  if (message.t === 'hello') view.setUint16(1, message.version);
  if (message.t === 'move') {
    view.setInt8(1, Math.round(message.x * DIRECTION_STEPS));
    view.setInt8(2, Math.round(message.y * DIRECTION_STEPS));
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
    case 'entered':
      view = frame(type, ENTERED_BYTES + message.tiles.length);
      view.setUint32(1, message.self);
      view.setUint16(5, message.width);
      view.setUint16(7, message.height);
      new Uint8Array(view.buffer).set(message.tiles, 1 + ENTERED_BYTES);
      break;
    case 'snapshot':
      view = frame(type, SNAPSHOT_BYTES + message.entities.length * ENTITY_BYTES);
      view.setUint32(1, message.tick);
      view.setUint32(5, message.steps);
      view.setFloat64(9, message.x);
      view.setFloat64(17, message.y);
      message.entities.forEach(({ id, x, y }, i) => {
        const at = 1 + SNAPSHOT_BYTES + i * ENTITY_BYTES;
        view.setUint32(at, id);
        view.setUint16(at + 4, Math.round(x * POSITION_STEPS));
        view.setUint16(at + 6, Math.round(y * POSITION_STEPS));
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
        width: view.getUint16(5),
        height: view.getUint16(7),
        tiles: data.slice(1 + ENTERED_BYTES),
      };
    case SERVER.snapshot: {
      const entities: EntityState[] = [];
      for (let at = 1 + SNAPSHOT_BYTES; at < data.length; at += ENTITY_BYTES)
        entities.push({
          id: view.getUint32(at),
          x: view.getUint16(at + 4) / POSITION_STEPS,
          y: view.getUint16(at + 6) / POSITION_STEPS,
        });
      return {
        t: 'snapshot',
        tick: view.getUint32(1),
        steps: view.getUint32(5),
        x: view.getFloat64(9),
        y: view.getFloat64(17),
        entities,
      };
    }
    default:
      throw new Error(`Unknown server message type ${type}`);
  }
}
