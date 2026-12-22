import type { IncomingMessage, Server } from 'node:http';
import {
  CLOSE_LOGGED_OUT,
  CLOSE_NO_CHARACTER,
  decodeClientMessage,
  encodeServerMessage,
  PROTOCOL_VERSION,
  type ServerMessage,
} from '@damn/shared';
import { WebSocketServer, type WebSocket } from 'ws';
import type { Session } from './accounts.js';
import { startLoop } from './loop.js';
import { World } from './world.js';

const HEARTBEAT_MS = 30_000;
/** A client this far behind skips snapshots instead of filling the server's memory. */
const MAX_BUFFERED_BYTES = 64 * 1024;

interface Connection {
  /** The login session it was opened with. Without one it cannot enter the game. */
  session: Session | null;
  /** The character it plays or is about to play. */
  character: number | null;
  /** Whether it is logged in and said hello with a matching version. */
  greeted: boolean;
  /** Whether it answered the last ping. */
  alive: boolean;
  /** Where the player is, once in the game. */
  place: ReturnType<World['join']> | null;
}

/** Runs the world and connects it to the WebSockets of logged-in players. */
export function createGame(
  server: Server,
  authenticate: (req: IncomingMessage) => Promise<Session | null>,
  ownsCharacter: (accountId: number, character: number) => Promise<boolean>,
) {
  const world = new World();
  const connections = new Map<WebSocket, Connection>();
  const sessions = new WeakMap<IncomingMessage, Session | null>();
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 1024,
    // Runs before the handshake finishes, so no message can arrive before the session is known.
    // A logged-out browser is let in, because it cannot read the reason of a refused handshake.
    verifyClient: ({ req }, accept) =>
      void authenticate(req).then(
        (session) => {
          sessions.set(req, session);
          accept(true);
        },
        (error: unknown) => {
          console.error('Cannot check a session', error);
          accept(false, 503);
        },
      ),
  });

  const send = (ws: WebSocket, message: ServerMessage) => ws.send(encodeServerMessage(message));
  const online = () => [...connections.values()].filter(({ greeted }) => greeted).length;
  const broadcastOnline = () => {
    const count = online();
    for (const [ws, { greeted }] of connections) if (greeted) send(ws, { t: 'online', count });
  };

  async function enter(ws: WebSocket, connection: Connection, character: number) {
    const { session } = connection;
    if (!session) return;
    // Set before the database answers, so that a second join is refused and a deletion finds it.
    connection.character = character;
    try {
      if (!(await ownsCharacter(session.accountId, character))) return ws.close(CLOSE_NO_CHARACTER);
    } catch (error) {
      console.error('Cannot check a character', error);
      return ws.close(1011);
    }
    // Closed while waiting, for example by logging out or deleting the character.
    if (ws.readyState !== ws.OPEN) return;
    connection.place = world.join();
    const { instance, player } = connection.place;
    const { width, height, tiles } = instance.map;
    send(ws, { t: 'entered', self: player.id, width, height, tiles });
  }

  /** Returns false when the message makes no sense, which only a broken client sends. */
  function handle(ws: WebSocket, connection: Connection, data: Uint8Array) {
    const message = decodeClientMessage(data);
    if (message?.t === 'hello' && !connection.greeted) {
      if (message.version !== PROTOCOL_VERSION) {
        send(ws, { t: 'outdated' });
        ws.close(1000);
        return true;
      }
      if (!connection.session) {
        ws.close(CLOSE_LOGGED_OUT);
        return true;
      }
      connection.greeted = true;
      broadcastOnline();
      return true;
    }
    if (message?.t === 'join' && connection.greeted && connection.character === null) {
      void enter(ws, connection, message.character);
      return true;
    }
    if (message?.t === 'move' && connection.place) {
      connection.place.instance.queueStep(connection.place.player, message);
      return true;
    }
    if (message?.t === 'shoot' && connection.place) {
      connection.place.instance.queueShot(connection.place.player, message.angle);
      return true;
    }
    if (message?.t === 'showProjectiles' && connection.place) {
      connection.place.player.showsProjectiles = message.show;
      return true;
    }
    return false;
  }

  wss.on('connection', (ws, req) => {
    const session = sessions.get(req) ?? null;
    const connection: Connection = {
      session,
      character: null,
      greeted: false,
      alive: true,
      place: null,
    };
    connections.set(ws, connection);
    ws.on('error', () => ws.terminate());
    ws.on('pong', () => (connection.alive = true));
    ws.on('message', (data, isBinary) => {
      // Messages sent before the client learned about the close still arrive here.
      if (ws.readyState !== ws.OPEN) return;
      // With the default binaryType every message is a single Buffer.
      if (!isBinary || !handle(ws, connection, data as Buffer)) ws.close(1008, 'Invalid message');
    });
    ws.on('close', () => {
      connections.delete(ws);
      if (connection.place) world.leave(connection.place.instance, connection.place.player);
      if (connection.greeted) broadcastOnline();
    });
  });

  const stopLoop = startLoop(() => {
    world.tick();
    for (const [ws, { place }] of connections) {
      if (!place || ws.bufferedAmount >= MAX_BUFFERED_BYTES) continue;
      send(ws, place.instance.snapshot(place.player));
      for (const fired of place.instance.firedNear(place.player)) send(ws, fired);
    }
  });

  const heartbeat = setInterval(() => {
    for (const [ws, connection] of connections) {
      if (!connection.alive || !connection.greeted) {
        ws.terminate();
        continue;
      }
      connection.alive = false;
      ws.ping();
    }
  }, HEARTBEAT_MS);

  /** Disconnects everyone who uses a login session that has just ended. */
  const kick = (ended: string) => {
    for (const [ws, { session }] of connections)
      if (session?.id === ended) ws.close(CLOSE_LOGGED_OUT);
  };

  /** Takes a deleted character out of the game. */
  const drop = (deleted: number) => {
    for (const [ws, { character }] of connections)
      if (character === deleted) ws.close(CLOSE_NO_CHARACTER);
  };

  const close = () => {
    stopLoop();
    clearInterval(heartbeat);
    for (const ws of wss.clients) ws.close(1012, 'Server restarting');
    // A client that never finishes closing must not block a deployment.
    setTimeout(() => wss.clients.forEach((ws) => ws.terminate()), 2000).unref();
    wss.close();
  };

  return { online, kick, drop, close };
}
