import { randomBytes } from 'node:crypto';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CLOSE_LOGGED_OUT,
  CLOSE_NO_CHARACTER,
  decodeServerMessage,
  encodeClientMessage,
  Kind,
  PROTOCOL_VERSION,
  type ServerMessage,
} from '@damn/shared';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import { createApp } from './app.js';
import { migrate } from './db/migrate.js';
import { openPglite } from './db/open.js';

let app: ReturnType<typeof createApp>;
let port: number;
let cookie: string;

const db = await openPglite('memory://');
beforeAll(async () => {
  await migrate(db);
  await db.query(`
    INSERT INTO accounts (email, nickname, password_hash) VALUES ('a@example.com', 'Ann', 'x');
    INSERT INTO characters (account_id, slot, class, name) VALUES (1, 1, 'mage', 'Oleg')
  `);
});
afterAll(() => db.close());

beforeEach(async () => {
  cookie = await addSession('1 day');
  const dir = await mkdtemp(join(tmpdir(), 'damn-'));
  await writeFile(join(dir, 'secret.txt'), 'secret');
  await mkdir(join(dir, 'dist'));
  await writeFile(join(dir, 'dist', 'index.html'), '<h1>game</h1>');
  app = createApp({ db, staticDir: join(dir, 'dist'), version: 'test' });
  await new Promise<void>((r) => app.server.listen(0, r));
  port = (app.server.address() as AddressInfo).port;
});
afterEach(() => app.close());

async function addSession(validFor: string) {
  const token = randomBytes(8).toString('hex');
  await db.query(
    `INSERT INTO sessions (token_hash, account_id, expires_at)
     VALUES (sha256(convert_to($1, 'UTF8')), 1, now() + $2::interval)`,
    [token, validFor],
  );
  return `__Host-session=${token}`;
}

/** A raw request, because fetch strips ".." from the path itself. */
const get = (path: string) =>
  new Promise<{ status?: number; body: string }>((done, fail) => {
    request({ port, path }, (res) => {
      let body = '';
      res.on('data', (d) => (body += d)).on('end', () => done({ status: res.statusCode, body }));
    })
      .on('error', fail)
      .end();
  });

const connect = (...first: (Uint8Array | string)[]) => connectAs(cookie, ...first);
const connectAs = async (cookie: string, ...first: (Uint8Array | string)[]) => {
  const ws = new WebSocket(`ws://localhost:${port}/ws`, { headers: { cookie } });
  const inbox: ServerMessage[] = [];
  ws.on('message', (d) => inbox.push(decodeServerMessage(d as Buffer)));
  const closed = new Promise<number>((r) => ws.on('close', r));
  await new Promise((r) => ws.on('open', r));
  for (const message of first) ws.send(message);
  const last = <T extends ServerMessage['t']>(t: T) =>
    inbox.findLast((m): m is Extract<ServerMessage, { t: T }> => m.t === t);
  const players = () => last('snapshot')?.entities.filter(({ kind }) => kind === Kind.player);
  return { ws, inbox, closed, last, players };
};
const hello = encodeClientMessage({ t: 'hello', version: PROTOCOL_VERSION });
const joinGame = encodeClientMessage({ t: 'join', character: 1 });
const shoot = encodeClientMessage({ t: 'shoot', angle: 0 });
const right = encodeClientMessage({ t: 'move', x: 1, y: 0 });

test('/health returns the version', async () => {
  const res = await get('/health');
  expect(res.status).toBe(200);
  expect(JSON.parse(res.body)).toEqual({ ok: true, version: 'test', online: 0 });
});

test('serves the page and nothing outside its directory', async () => {
  expect((await get('/')).body).toContain('game');
  expect((await get('/../secret.txt')).status).toBe(404);
  expect((await get('/..%2fsecret.txt')).status).toBe(404);
  expect((await get('/%zz')).status).toBe(404);
});

test('players see the online count, also after one of them leaves', async () => {
  const a = await connect(hello);
  const b = await connect(hello);
  await expect.poll(() => a.inbox.at(-1)).toEqual({ t: 'online', count: 2 });
  b.ws.close();
  await expect.poll(() => a.inbox.at(-1)).toEqual({ t: 'online', count: 1 });
});

test('an old client is told to refresh', async () => {
  const old = await connect(encodeClientMessage({ t: 'hello', version: PROTOCOL_VERSION - 1 }));
  await old.closed;
  expect(old.inbox).toEqual([{ t: 'outdated' }]);
});

test('nobody enters the game without a valid session', async () => {
  for (const cookie of ['', '__Host-session=made-up', await addSession('-1 second')]) {
    const stranger = await connectAs(cookie, hello, joinGame);
    expect(await stranger.closed).toBe(CLOSE_LOGGED_OUT);
    expect(stranger.inbox).toEqual([]);
  }
});

test('logging out ends the session and disconnects only its own player', async () => {
  const other = await connect(hello, joinGame);
  const mine = await addSession('1 day');
  const player = await connectAs(mine, hello, joinGame);
  await expect.poll(() => player.last('snapshot')).toBeDefined();

  const url = `http://localhost:${port}/api/logout`;
  const response = await fetch(url, { method: 'POST', headers: { cookie: mine } });
  expect(response.headers.get('set-cookie')).toContain('Max-Age=0');
  expect(await player.closed).toBe(CLOSE_LOGGED_OUT);
  expect(await (await connectAs(mine, hello)).closed).toBe(CLOSE_LOGGED_OUT);
  expect(other.ws.readyState).toBe(WebSocket.OPEN);
});

test('only an existing character of the account can be played', async () => {
  const join = encodeClientMessage({ t: 'join', character: 2 });
  const player = await connect(hello, join);
  expect(await player.closed).toBe(CLOSE_NO_CHARACTER);
  expect(player.last('entered')).toBeUndefined();
});

test('deleting the character takes it out of the game', async () => {
  const { rows } = await db.query(
    `INSERT INTO characters (account_id, slot, class, name) VALUES (1, 2, 'shade', 'Vesna')
     RETURNING id`,
  );
  const [{ id }] = rows as [{ id: number }];
  const other = await connect(hello, joinGame);
  const player = await connect(hello, encodeClientMessage({ t: 'join', character: id }));
  await expect.poll(() => player.last('snapshot')).toBeDefined();

  const response = await fetch(`http://localhost:${port}/api/characters/delete`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ id, name: 'Vesna' }),
  });
  expect(response.status).toBe(204);
  expect(await player.closed).toBe(CLOSE_NO_CHARACTER);
  expect(other.ws.readyState).toBe(WebSocket.OPEN);
});

test('players in the same place see each other joinGame, move and leave', async () => {
  const a = await connect(hello, joinGame);
  const b = await connect(hello, joinGame);
  await expect.poll(() => a.players()?.length).toBe(2);
  const id = b.last('entered')?.self;
  const seenByA = () => a.last('snapshot')?.entities.find((e) => e.id === id);
  const startX = seenByA()?.x ?? NaN;

  for (let i = 0; i < 5; i++) b.ws.send(right);
  await expect.poll(() => seenByA()?.x).toBeGreaterThan(startX + 1);

  b.ws.close();
  await expect.poll(() => a.players()?.length).toBe(1);
});

test('other players’ projectiles are sent only to those who turned them on', async () => {
  const byDefault = await connect(hello, joinGame);
  const curious = await connect(hello, joinGame);
  await expect.poll(() => curious.last('entered')).toBeDefined();
  curious.ws.send(encodeClientMessage({ t: 'showProjectiles', show: true }));
  const shooter = await connect(hello, joinGame);
  await expect.poll(() => curious.players()?.length).toBe(3);
  shooter.ws.send(shoot);
  await expect.poll(() => curious.last('fired')).toMatchObject({ shot: { angle: 0 } });

  const { tick = 0 } = curious.last('fired') ?? {};
  for (const player of [byDefault, shooter]) {
    await expect.poll(() => player.last('snapshot')?.tick).toBeGreaterThan(tick + 2);
    expect(player.last('fired')).toBeUndefined();
  }
});

test('a modified client flooding the server with steps gets no farther than the well', async () => {
  const cheater = await connect(hello, joinGame);
  await expect.poll(() => cheater.last('snapshot')).toBeDefined();
  const down = encodeClientMessage({ t: 'move', x: 0, y: 1 });
  const flood = setInterval(() => {
    for (let i = 0; i < 100; i++) cheater.ws.send(down);
  }, 5);
  // The well stands 5 tiles below the centre of the map, where players start.
  await expect.poll(() => cheater.last('snapshot')?.y, { timeout: 4000 }).toBeCloseTo(37);
  const { tick = 0 } = cheater.last('snapshot') ?? {};
  await expect.poll(() => cheater.last('snapshot')?.tick).toBeGreaterThan(tick + 10);
  clearInterval(flood);
  expect(cheater.last('snapshot')?.y).toBeCloseTo(37);
});

test('someone who has not joined the game gets no snapshots', async () => {
  const watcher = await connect(hello);
  const player = await connect(hello, joinGame);
  await expect.poll(() => player.last('snapshot')).toBeDefined();
  expect(watcher.inbox.every((m) => m.t === 'online')).toBe(true);
});

test.each<[string, (Uint8Array | string)[]]>([
  ['text', ['garbage']],
  ['empty', [new Uint8Array()]],
  ['unknown type', [new Uint8Array([255, 1, 2])]],
  ['garbage after hello', [hello, new Uint8Array([3])]],
  ['join before hello', [joinGame]],
  ['move before join', [hello, right]],
  ['shot before join', [hello, shoot]],
  ['second hello', [hello, hello]],
  ['second join', [hello, joinGame, joinGame]],
])('an invalid message closes only that connection: %s', async (_name, messages) => {
  const good = await connect(hello, joinGame);
  expect(await (await connect(...messages)).closed).toBe(1008);

  const received = good.inbox.length;
  await expect.poll(() => good.inbox.length).toBeGreaterThan(received + 2);
  expect(good.players()).toHaveLength(1);
});

test('an oversized message closes only that connection', async () => {
  const good = await connect(hello);
  expect(await (await connect(hello, new Uint8Array(5000))).closed).toBe(1009);
  await expect.poll(() => good.last('online')).toEqual({ t: 'online', count: 1 });
});
