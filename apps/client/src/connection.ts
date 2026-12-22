import {
  CLOSE_LOGGED_OUT,
  CLOSE_NO_CHARACTER,
  decodeServerMessage,
  encodeClientMessage,
  PROTOCOL_VERSION,
  type ClientMessage,
  type ServerMessage,
  type Vector,
} from '@damn/shared';

export type ConnectionState =
  | { kind: 'connecting' }
  | { kind: 'online'; count: number }
  | { kind: 'loggedOut' }
  /** The character to play has been deleted. */
  | { kind: 'noCharacter' }
  | { kind: 'outdated' };
export type WorldMessage = Extract<ServerMessage, { t: 'entered' | 'snapshot' | 'fired' }>;

interface Handlers {
  onState: (state: ConnectionState) => void;
  onWorld: (message: WorldMessage) => void;
}

const MAX_RETRY_MS = 15_000;

/** Keeps a connection to the server and reopens it when it drops. */
export function connect({ onState, onWorld }: Handlers) {
  let attempt = 0;
  let ws: WebSocket;
  /** The character being played. */
  let playing: number | null = null;
  /** The server knows this player's character, so it accepts actions. */
  let entered = false;
  /** Whether to be told about the projectiles of other players. The server starts with no. */
  let projectiles = false;

  const send = (message: ClientMessage) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(encodeClientMessage(message));
  };

  const open = () => {
    let outdated = false;
    ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/ws`);
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      send({ t: 'hello', version: PROTOCOL_VERSION });
      if (playing !== null) send({ t: 'join', character: playing });
    };
    ws.onmessage = (event: MessageEvent<ArrayBuffer>) => {
      const message = decodeServerMessage(new Uint8Array(event.data));
      switch (message.t) {
        case 'online':
          attempt = 0;
          return onState({ kind: 'online', count: message.count });
        case 'outdated':
          outdated = true;
          return onState({ kind: 'outdated' });
        case 'entered':
          entered = true;
          if (projectiles) send({ t: 'showProjectiles', show: true });
          return onWorld(message);
        case 'snapshot':
        case 'fired':
          return onWorld(message);
      }
    };
    ws.onclose = ({ code }) => {
      entered = false;
      if (outdated) return;
      if (code === CLOSE_LOGGED_OUT) {
        playing = null;
        return onState({ kind: 'loggedOut' });
      }
      if (code === CLOSE_NO_CHARACTER) return onState({ kind: 'noCharacter' });
      onState({ kind: 'connecting' });
      // Jitter spreads out all players reconnecting after a server restart.
      const delay = Math.min(MAX_RETRY_MS, 500 * 2 ** attempt++) * (0.5 + Math.random() / 2);
      setTimeout(open, delay);
    };
  };
  open();

  return {
    /** Tries again after logging in. */
    reconnect: open,
    /** Enters the world, again after every reconnection. */
    join(character: number) {
      if (playing !== null) return;
      playing = character;
      send({ t: 'join', character });
    },
    /** Asks for the projectiles of other players, or to leave them out. */
    showProjectiles(show: boolean) {
      if (show === projectiles) return;
      projectiles = show;
      if (entered) send({ t: 'showProjectiles', show });
    },
    /** Walks for one tick. */
    step({ x, y }: Vector) {
      if (entered) send({ t: 'move', x, y });
    },
    /** Shoots from where the steps so far lead. */
    shoot(angle: number) {
      if (entered) send({ t: 'shoot', angle });
    },
  };
}
