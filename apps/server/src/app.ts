import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { PROTOCOL_VERSION, parseClientMessage, type ServerMessage } from '@damn/shared';
import { WebSocketServer, WebSocket } from 'ws';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
const HEARTBEAT_MS = 30_000;

export interface AppOptions {
  staticDir: string;
  version: string;
}

export function createApp({ staticDir, version }: AppOptions) {
  const root = resolve(staticDir);
  /** Połączenia, które się przywitały. Wartość: czy odpowiedziały na ostatni ping. */
  const players = new Map<WebSocket, boolean>();

  const server = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0] ?? '/';
    if (path === '/health') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ok: true, version, online: players.size }));
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return void res.writeHead(405).end();
    void serveFile(root, path, req.method === 'HEAD', res);
  });

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });

  const send = (ws: WebSocket, message: ServerMessage) => ws.send(JSON.stringify(message));
  const broadcastOnline = () => {
    for (const ws of players.keys()) send(ws, { t: 'online', count: players.size });
  };

  wss.on('connection', (ws) => {
    ws.on('error', () => ws.terminate());
    ws.on('pong', () => players.has(ws) && players.set(ws, true));
    ws.on('message', (data, isBinary) => {
      const message = isBinary ? null : parseClientMessage(data.toString());
      if (!message) return ws.close(1008, 'Nieznana wiadomość');
      if (message.v !== PROTOCOL_VERSION) {
        send(ws, { t: 'outdated' });
        return ws.close(1000);
      }
      players.set(ws, true);
      broadcastOnline();
    });
    ws.on('close', () => {
      if (players.delete(ws)) broadcastOnline();
    });
  });

  const heartbeat = setInterval(() => {
    for (const [ws, alive] of players) {
      if (!alive) {
        ws.terminate();
        continue;
      }
      players.set(ws, false);
      ws.ping();
    }
  }, HEARTBEAT_MS);

  const close = () =>
    new Promise<void>((done) => {
      clearInterval(heartbeat);
      for (const ws of wss.clients) ws.close(1012, 'Restart serwera');
      // Klient, który nie domknie połączenia, nie może zablokować wdrożenia.
      setTimeout(() => wss.clients.forEach((ws) => ws.terminate()), 2000).unref();
      wss.close();
      server.close(() => done());
      server.closeIdleConnections();
    });

  return { server, close };
}

async function serveFile(root: string, urlPath: string, headOnly: boolean, res: ServerResponse) {
  let file: string;
  try {
    file = resolve(join(root, decodeURIComponent(urlPath === '/' ? '/index.html' : urlPath)));
    if (!file.startsWith(root + sep)) throw new Error('Ścieżka poza katalogiem');
    if (!(await stat(file)).isFile()) throw new Error('To nie plik');
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Nie znaleziono');
    return;
  }
  res.writeHead(200, {
    'content-type': MIME[extname(file)] ?? 'application/octet-stream',
    'x-content-type-options': 'nosniff',
    // Vite dodaje hash do nazw w assets/, więc tylko te pliki są niezmienne.
    'cache-control': urlPath.startsWith('/assets/')
      ? 'public, max-age=31536000, immutable'
      : 'no-cache',
  });
  if (headOnly) return void res.end();
  createReadStream(file)
    .on('error', () => res.destroy())
    .pipe(res);
}
