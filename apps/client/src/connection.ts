import {
  CLOSE_LOGGED_OUT,
  decodeServerMessage,
  encodeClientMessage,
  PROTOCOL_VERSION,
  type ClientMessage,
  type ServerMessage,
} from '@damn/shared';

export type ConnectionState =
  | { kind: 'connecting' }
  | { kind: 'online'; count: number }
  | { kind: 'loggedOut' }
  | { kind: 'outdated' };
export type WorldMessage = Extract<ServerMessage, { t: 'entered' | 'snapshot' }>;

interface Handlers {
  onState: (state: ConnectionState) => void;
  onWorld: (message: WorldMessage) => void;
}

const MAX_RETRY_MS = 15_000;

/** Keeps a connection to the server and reopens it when it drops. */
export function connect({ onState, onWorld }: Handlers) {
  let attempt = 0;
  let ws: WebSocket;
  let playing = false;
  /** The server knows this player's character, so it accepts movement. */
  let entered = false;
  let direction = { x: 0, y: 0 };

  const send = (message: ClientMessage) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(encodeClientMessage(message));
  };

  const open = () => {
    let outdated = false;
    ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/ws`);
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      send({ t: 'hello', version: PROTOCOL_VERSION });
      if (playing) send({ t: 'join' });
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
          // A key may already be held down, also while reconnecting.
          send({ t: 'move', ...direction });
          return onWorld(message);
        case 'snapshot':
          return onWorld(message);
      }
    };
    ws.onclose = ({ code }) => {
      entered = false;
      if (outdated) return;
      if (code === CLOSE_LOGGED_OUT) {
        playing = false;
        return onState({ kind: 'loggedOut' });
      }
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
    join() {
      if (playing) return;
      playing = true;
      send({ t: 'join' });
    },
    move(x: number, y: number) {
      if (x === direction.x && y === direction.y) return;
      direction = { x, y };
      if (entered) send({ t: 'move', x, y });
    },
  };
}
