import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PROTOCOL_VERSION } from '@damn/shared';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import { createApp } from './app.js';

let app: ReturnType<typeof createApp>;
let port: number;

beforeEach(async () => {
  const dir = await mkdtemp(join(tmpdir(), 'damn-'));
  await writeFile(join(dir, 'secret.txt'), 'secret');
  await mkdir(join(dir, 'dist'));
  await writeFile(join(dir, 'dist', 'index.html'), '<h1>game</h1>');
  app = createApp({ staticDir: join(dir, 'dist'), version: 'test' });
  await new Promise<void>((r) => app.server.listen(0, r));
  port = (app.server.address() as AddressInfo).port;
});
afterEach(() => app.close());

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

const connect = async (first: string) => {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const inbox: unknown[] = [];
  ws.on('message', (d) => inbox.push(JSON.parse(d.toString())));
  const closed = new Promise<number>((r) => ws.on('close', r));
  await new Promise((r) => ws.on('open', r));
  ws.send(first);
  return { ws, inbox, closed };
};
const hello = JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION });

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
  const old = await connect(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION - 1 }));
  await old.closed;
  expect(old.inbox).toEqual([{ t: 'outdated' }]);
});

test.each(['garbage', 'null', '{"t":"hello"}', '[]'])(
  'invalid message %s closes only that connection',
  async (raw) => {
    expect(await (await connect(raw)).closed).toBe(1008);
    expect((await get('/health')).status).toBe(200);
  },
);
