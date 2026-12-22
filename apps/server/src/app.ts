import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { Location } from '@damn/shared';
import { createAccounts } from './accounts.js';
import { createCharacters } from './characters.js';
import type { Db } from './db/migrate.js';
import { createGame } from './game.js';
import { createItemStore } from './items.js';
import type { Mailer } from './mailer.js';
import { createPlan } from './plan.js';
import { createProgressStore } from './progress.js';
import { createRanking } from './ranking.js';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
};

// Everything comes from our own server, so injected code has nowhere to come from or to report to.
const SECURITY_HEADERS = {
  'content-security-policy': [
    "default-src 'self'",
    // Pixi checks what the browser supports with pictures and workers made in the page.
    "img-src 'self' data: blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
  'cross-origin-opener-policy': 'same-origin',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
};

export interface AppOptions {
  db: Db;
  /** Without it nobody can recover a forgotten password. */
  mailer?: Mailer | null;
  staticDir: string;
  version: string;
  /** How often everyone in the game is saved. */
  saveIntervalMs?: number;
  /** Where players enter the world. */
  start?: Location;
  /** Told after every tick of the game how many milliseconds it took. */
  onTick?: (ms: number) => void;
}

export function createApp({
  db,
  mailer = null,
  staticDir,
  version,
  saveIntervalMs = 30_000,
  start = Location.town,
  onTick,
}: AppOptions) {
  const root = resolve(staticDir);
  const server = createServer((req, res) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
    const path = (req.url ?? '/').split('?')[0] ?? '/';
    if (path === '/health') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ok: true, version, online: game.online() }));
      return;
    }
    if (path === '/api/characters' || path.startsWith('/api/characters/'))
      return void characters.handle(path, req, res);
    if (path === '/api/ranking') return void ranking.handle(path, req, res);
    if (path === '/api/plan' || path.startsWith('/api/plan/'))
      return void plan.handle(path, req, res);
    if (path.startsWith('/api/')) return void accounts.handle(path, req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') return void res.writeHead(405).end();
    void serveFile(root, path, req.method === 'HEAD', res);
  });

  const accounts = createAccounts(db, mailer, {
    onSessionEnd: (session) => game.kick(session),
    onCharacterDelete: (id) => game.drop(id),
  });
  const characters = createCharacters(db, accounts.authenticate, (id) => game.drop(id));
  const ranking = createRanking(db, accounts.authenticate);
  const plan = createPlan(db, accounts.authenticate);
  const game = createGame(
    server,
    accounts.authenticate,
    createProgressStore(db),
    createItemStore(db),
    saveIntervalMs,
    start,
    onTick,
  );

  /** Saves everyone and disconnects them. The database must stay open until it is done. */
  const close = async () => {
    const saved = game.close();
    await new Promise<void>((done) => {
      server.close(() => done());
      server.closeIdleConnections();
    });
    await saved;
  };

  return { server, world: game.world, close };
}

/** Pages with an address of their own. */
const PAGES: Record<string, string> = { '/': '/index.html', '/plan': '/plan.html' };

async function serveFile(root: string, urlPath: string, headOnly: boolean, res: ServerResponse) {
  let file: string;
  try {
    file = resolve(join(root, decodeURIComponent(PAGES[urlPath] ?? urlPath)));
    if (!file.startsWith(root + sep)) throw new Error('Path outside the directory');
    if (!(await stat(file)).isFile()) throw new Error('Not a file');
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }
  res.writeHead(200, {
    'content-type': MIME[extname(file)] ?? 'application/octet-stream',
    // Vite hashes the names in assets/, so only those files are immutable.
    'cache-control': urlPath.startsWith('/assets/')
      ? 'public, max-age=31536000, immutable'
      : 'no-cache',
  });
  if (headOnly) return void res.end();
  createReadStream(file)
    .on('error', () => res.destroy())
    .pipe(res);
}
