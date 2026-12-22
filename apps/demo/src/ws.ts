/**
 * Stands in for the `ws` package in the demo, where the server runs in the same page as the client.
 * It has only what apps/server/src/game.ts and apps/client/src/connection.ts use.
 */

type Listener = (...args: never[]) => void;

/** What the game server attaches itself to, instead of an HTTP server. */
export interface LocalServer {
  connect?: (client: LocalWebSocket) => void;
}

class Emitter {
  private readonly listeners = new Map<string, Listener[]>();

  on(event: string, listener: Listener) {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
  }

  emit(event: string, ...args: unknown[]) {
    for (const listener of this.listeners.get(event) ?? []) listener(...(args as never[]));
  }
}

/** The server's end of a connection. */
export class WebSocket extends Emitter {
  readonly OPEN = 1;
  readonly bufferedAmount = 0;

  constructor(private readonly client: LocalWebSocket) {
    super();
  }

  get readyState() {
    return this.client.readyState;
  }

  send(data: Uint8Array) {
    this.client.receive(data);
  }

  ping() {
    queueMicrotask(() => this.emit('pong'));
  }

  close(code = 1005) {
    this.client.close(code);
  }

  terminate() {
    this.client.close(1006);
  }
}

interface ServerOptions {
  server: LocalServer;
  verifyClient: (info: { req: object }, accept: (accepted: boolean) => void) => void;
}

export class WebSocketServer extends Emitter {
  readonly clients = new Set<WebSocket>();

  constructor({ server, verifyClient }: ServerOptions) {
    super();
    server.connect = (client) => {
      const req = {};
      verifyClient({ req }, (accepted) => {
        if (!accepted) return client.close(1006);
        const socket = new WebSocket(client);
        if (!client.open(socket)) return;
        this.clients.add(socket);
        socket.on('close', () => this.clients.delete(socket));
        this.emit('connection', socket, req);
        client.onopen?.();
      });
    };
  }

  close() {
    this.emit('close');
  }
}

/** The client's end of a connection. Replaces the WebSocket of the browser. */
export class LocalWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 3;
  /** Set before the client starts. */
  static server: LocalServer = {};

  readyState = LocalWebSocket.CONNECTING;
  binaryType = 'arraybuffer';
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: ArrayBuffer }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  private socket?: WebSocket;

  constructor() {
    // Later, because the client sets its handlers only after this returns.
    queueMicrotask(() => LocalWebSocket.server.connect?.(this));
  }

  /** Returns false when the client gave up in the meantime. */
  open(socket: WebSocket) {
    if (this.readyState !== LocalWebSocket.CONNECTING) return false;
    this.socket = socket;
    this.readyState = LocalWebSocket.OPEN;
    return true;
  }

  // Messages arrive after the sender has finished, as over a network. Copies, because the
  // receiver may keep them.
  send(data: Uint8Array) {
    const copy = data.slice();
    queueMicrotask(() => this.socket?.emit('message', copy, true));
  }

  receive(data: Uint8Array) {
    if (this.readyState !== LocalWebSocket.OPEN) return;
    const { buffer } = new Uint8Array(data);
    queueMicrotask(() => this.onmessage?.({ data: buffer }));
  }

  close(code = 1005) {
    if (this.readyState === LocalWebSocket.CLOSED) return;
    this.readyState = LocalWebSocket.CLOSED;
    queueMicrotask(() => {
      this.socket?.emit('close', code);
      this.onclose?.({ code });
    });
  }
}
