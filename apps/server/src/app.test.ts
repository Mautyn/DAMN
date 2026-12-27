import { randomBytes } from 'node:crypto';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ELIXIRS,
  CLOSE_LOGGED_OUT,
  CLOSE_NO_CHARACTER,
  CLOSE_RECONNECTING,
  CLOSE_REPLACED,
  decodeServerMessage,
  encodeClientMessage,
  itemFor,
  Kind,
  Location,
  Look,
  newProgress,
  POSITIONS,
  PROTOCOL_VERSION,
  statsOf,
  type ServerMessage,
} from '@damn/shared';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { WebSocket } from 'ws';
import { createApp } from './app.js';
import { grantCoins } from './coins.js';
import { COMBAT_TICKS } from './combat.js';
import { migrate } from './db/migrate.js';
import { openPglite } from './db/open.js';
import { MAX_DROPS } from './loot.js';
import { createMonster } from './monsters.js';
import { OUTLANDS_SIZE } from './outlands.js';
import { hashPassword } from './password.js';

let app: ReturnType<typeof createApp>;
let port: number;
let dir: string;

const db = await openPglite('memory://');
beforeAll(() => migrate(db));
afterAll(() => db.close());

beforeEach(async () => {
  answers = true;
  dir = await mkdtemp(join(tmpdir(), 'damn-'));
  await writeFile(join(dir, 'secret.txt'), 'secret');
  await mkdir(join(dir, 'dist'));
  await writeFile(join(dir, 'dist', 'index.html'), '<h1>game</h1>');
  await start();
});
afterEach(() => app.close());

/** Most tests need the open map of the Outlands. */
async function start(saveIntervalMs?: number, location: Location = Location.outlands) {
  app = createApp({
    db,
    staticDir: join(dir, 'dist'),
    version: 'test',
    saveIntervalMs,
    start: location,
  });
  await new Promise<void>((r) => app.server.listen(0, r));
  port = (app.server.address() as AddressInfo).port;
}

/** A new account with one character, logged in. */
async function addPlayer() {
  const { rows } = await db.query(
    `INSERT INTO accounts (email, nickname, password_hash)
     VALUES (gen_random_uuid(), gen_random_uuid(), 'x') RETURNING id`,
    [],
  );
  const [{ id: account }] = rows as [{ id: number }];
  const character = await addCharacter(account, 1);
  return { account, character, cookie: await addSession(account, '1 day') };
}

async function addCharacter(account: number, slot: number) {
  const { rows } = await db.query(
    `INSERT INTO characters (account_id, slot, class, name) VALUES ($1, $2, 'mage', 'Oleg')
     RETURNING id`,
    [account, slot],
  );
  return (rows as [{ id: number }])[0].id;
}

async function addSession(account: number, validFor: string) {
  const token = randomBytes(8).toString('hex');
  await db.query(
    `INSERT INTO sessions (token_hash, account_id, expires_at)
     VALUES (sha256(convert_to($1, 'UTF8')), $2, now() + $3::interval)`,
    [token, account, validFor],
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

/** Whether test clients answer `entered` like the real one. */
let answers = true;

const connectAs = async (cookie: string, ...first: (Uint8Array | string)[]) => {
  const ws = new WebSocket(`ws://localhost:${port}/ws`, { headers: { cookie } });
  const inbox: ServerMessage[] = [];
  ws.on('message', (d) => {
    const message = decodeServerMessage(d as Buffer);
    inbox.push(message);
    if (message.t === 'entered' && answers) ws.send(encodeClientMessage({ t: 'arrived' }));
  });
  const closed = new Promise<number>((r) => ws.on('close', r));
  await new Promise((r) => ws.on('open', r));
  for (const message of first) ws.send(message);
  const last = <T extends ServerMessage['t']>(t: T) =>
    inbox.findLast((m): m is Extract<ServerMessage, { t: T }> => m.t === t);
  const players = () => last('snapshot')?.entities.filter(({ kind }) => kind === Kind.player);
  return { ws, inbox, closed, last, players };
};
const hello = encodeClientMessage({ t: 'hello', version: PROTOCOL_VERSION });
const joinAs = (character: number) => encodeClientMessage({ t: 'join', character });
/** Enters the game with the character of `addPlayer`. */
const play = ({ cookie, character }: { cookie: string; character: number }) =>
  connectAs(cookie, hello, joinAs(character));
/** Connects a new player. A function among the messages gets the character. */
const connect = async (...first: (Uint8Array | string | typeof joinAs)[]) => {
  const { cookie, character } = await addPlayer();
  return connectAs(cookie, ...first.map((m) => (typeof m === 'function' ? m(character) : m)));
};
const shoot = encodeClientMessage({ t: 'shoot', angle: 0 });
const right = encodeClientMessage({ t: 'move', x: 1, y: 0 });

test('/health returns the version', async () => {
  const res = await get('/health');
  expect(res.status).toBe(200);
  expect(JSON.parse(res.body)).toEqual({ ok: true, version: 'test', online: 0 });
});

test('protects the page from other sites', async () => {
  const { headers } = await fetch(`http://localhost:${port}/`);
  expect(headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
  expect(headers.get('x-content-type-options')).toBe('nosniff');
});

test('refuses a WebSocket opened by another site', async () => {
  const { cookie } = await addPlayer();
  const open = (origin: string) =>
    new Promise<string>((done) => {
      const ws = new WebSocket(`ws://localhost:${port}/ws`, { headers: { cookie }, origin });
      ws.on('open', () => (ws.close(), done('open')));
      ws.on('error', ({ message }) => done(message));
    });
  expect(await open(`http://localhost:${port}`)).toBe('open');
  expect(await open('http://evil.localhost')).toContain('403');
  expect(await open('null')).toContain('403');
});

test('deleting an account ends its game', async () => {
  const player = await addPlayer();
  const { closed } = await play(player);
  await vi.waitFor(() => expect(app.world.instances.size).toBe(1));
  await db.query('UPDATE accounts SET password_hash = $2 WHERE id = $1', [
    player.account,
    await hashPassword('correct horse'),
  ]);
  const response = await fetch(`http://localhost:${port}/api/account/delete`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: player.cookie },
    body: JSON.stringify({ password: 'correct horse' }),
  });
  expect(response.status).toBe(204);
  expect(await closed).toBe(CLOSE_LOGGED_OUT);
  expect(app.world.instances.size).toBe(0);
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
  const { account, character } = await addPlayer();
  for (const cookie of ['', '__Host-session=made-up', await addSession(account, '-1 second')]) {
    const stranger = await play({ cookie, character });
    expect(await stranger.closed).toBe(CLOSE_LOGGED_OUT);
    expect(stranger.inbox).toEqual([]);
  }
});

test('logging out ends the session and disconnects only its own player', async () => {
  const other = await connect(hello, joinAs);
  const me = await addPlayer();
  const mine = me.cookie;
  const player = await play(me);
  await expect.poll(() => player.last('snapshot')).toBeDefined();

  const url = `http://localhost:${port}/api/logout`;
  const response = await fetch(url, { method: 'POST', headers: { cookie: mine } });
  expect(response.headers.get('set-cookie')).toContain('Max-Age=0');
  expect(await player.closed).toBe(CLOSE_LOGGED_OUT);
  expect(await (await connectAs(mine, hello)).closed).toBe(CLOSE_LOGGED_OUT);
  expect(other.ws.readyState).toBe(WebSocket.OPEN);
});

test('only an existing character of the account can be played', async () => {
  const { cookie } = await addPlayer();
  const { character: foreign } = await addPlayer();
  for (const character of [foreign, 0, 2 ** 32 - 1]) {
    const player = await play({ cookie, character });
    expect(await player.closed).toBe(CLOSE_NO_CHARACTER);
    expect(player.last('entered')).toBeUndefined();
  }
});

test('nobody can take over a character of another account that is in the game', async () => {
  const me = await addPlayer();
  const player = await play(me);
  await expect.poll(() => player.last('snapshot')).toBeDefined();
  const { cookie } = await addPlayer();
  const thief = await play({ cookie, character: me.character });
  expect(await thief.closed).toBe(CLOSE_NO_CHARACTER);
  expect(thief.last('entered')).toBeUndefined();
  expect(player.ws.readyState).toBe(WebSocket.OPEN);
});

test('deleting the character takes it out of the game', async () => {
  const me = await addPlayer();
  const { cookie, character: id } = me;
  const other = await connect(hello, joinAs);
  const player = await play(me);
  await expect.poll(() => player.last('snapshot')).toBeDefined();

  const response = await fetch(`http://localhost:${port}/api/characters/delete`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ id, name: 'Oleg' }),
  });
  expect(response.status).toBe(204);
  expect(await player.closed).toBe(CLOSE_NO_CHARACTER);
  expect(other.ws.readyState).toBe(WebSocket.OPEN);
});

test('players in the same place see each other joinAs, move and leave', async () => {
  const a = await connect(hello, joinAs);
  const b = await connect(hello, joinAs);
  await expect.poll(() => a.players()?.length).toBe(2);
  // Their messages come in any order, so the other one may already see this player.
  await expect.poll(() => b.last('entered')).toBeDefined();
  const id = b.last('entered')?.self;
  const seenByA = () => a.last('snapshot')?.entities.find((e) => e.id === id);
  const startX = seenByA()?.x ?? NaN;

  for (let i = 0; i < 5; i++) b.ws.send(right);
  await expect.poll(() => seenByA()?.x).toBeGreaterThan(startX + 1);

  b.ws.close();
  await expect.poll(() => a.players()?.length).toBe(1);
});

test('other players’ projectiles are sent only to those who turned them on', async () => {
  const byDefault = await connect(hello, joinAs);
  const curious = await connect(hello, joinAs);
  await expect.poll(() => curious.last('entered')).toBeDefined();
  curious.ws.send(encodeClientMessage({ t: 'showProjectiles', show: true }));
  const shooter = await connect(hello, joinAs);
  await expect.poll(() => curious.players()?.length).toBe(3);
  shooter.ws.send(shoot);
  await expect.poll(() => curious.last('fired')).toMatchObject({ shot: { look: Look.bolt } });

  const { tick = 0 } = curious.last('fired') ?? {};
  for (const player of [byDefault, shooter]) {
    await expect.poll(() => player.last('snapshot')?.tick).toBeGreaterThan(tick + 2);
    expect(player.last('fired')).toBeUndefined();
  }
});

test('players see each other in town and cannot shoot there', async () => {
  await app.close();
  await start(undefined, Location.town);
  const a = await connect(hello, joinAs);
  const b = await connect(hello, joinAs);
  await expect.poll(() => a.last('entered')).toMatchObject({ location: Location.town });
  await expect.poll(() => a.players()?.length).toBe(2);
  await expect.poll(() => b.players()?.length).toBe(2);

  b.ws.send(encodeClientMessage({ t: 'showProjectiles', show: true }));
  a.ws.send(shoot);
  a.ws.send(right);
  // The step was sent after the shot, so by now the server has dealt with both.
  await expect.poll(() => a.last('snapshot')?.steps).toBe(1);
  const { tick = 0 } = a.last('snapshot') ?? {};
  await expect.poll(() => b.last('snapshot')?.tick).toBeGreaterThan(tick + 2);
  expect(b.last('fired')).toBeUndefined();
  expect(a.ws.readyState).toBe(WebSocket.OPEN);
});

test('a modified client flooding the server with steps gets no farther than the well', async () => {
  const cheater = await connect(hello, joinAs);
  await expect.poll(() => cheater.last('snapshot')).toBeDefined();
  const down = encodeClientMessage({ t: 'move', x: 0, y: 1 });
  const flood = setInterval(() => {
    for (let i = 0; i < 100; i++) cheater.ws.send(down);
  }, 5);
  // The well stands 5 tiles below the starting point, which is the centre of the map.
  const well = OUTLANDS_SIZE / 2 + 5;
  await expect.poll(() => cheater.last('snapshot')?.y, { timeout: 4000 }).toBeCloseTo(well);
  const { tick = 0 } = cheater.last('snapshot') ?? {};
  await expect.poll(() => cheater.last('snapshot')?.tick).toBeGreaterThan(tick + 10);
  clearInterval(flood);
  expect(cheater.last('snapshot')?.y).toBeCloseTo(well);
});

test('someone who has not joined the game gets no snapshots', async () => {
  const watcher = await connect(hello);
  const player = await connect(hello, joinAs);
  await expect.poll(() => player.last('snapshot')).toBeDefined();
  expect(watcher.inbox.every((m) => m.t === 'online')).toBe(true);
});

test.each<[string, (Uint8Array | string | typeof joinAs)[]]>([
  ['text', ['garbage']],
  ['empty', [new Uint8Array()]],
  ['unknown type', [new Uint8Array([255, 1, 2])]],
  ['garbage after hello', [hello, new Uint8Array([3])]],
  ['join before hello', [joinAs]],
  ['move before join', [hello, right]],
  ['shot before join', [hello, shoot]],
  ['moving an item before join', [hello, encodeClientMessage({ t: 'moveItem', from: 4, to: 0 })]],
  ['second hello', [hello, hello]],
  ['second join', [hello, joinAs, joinAs]],
])('an invalid message closes only that connection: %s', async (_name, messages) => {
  const good = await connect(hello, joinAs);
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

test('the dead are moved to town with their progress, which is saved at once', async () => {
  const me = await addPlayer();
  const player = await play(me);
  await expect.poll(() => player.last('entered')).toMatchObject({ location: Location.outlands });
  Object.assign(onlyPlayer().progress, { level: 3, xp: 50, points: 100 });
  killOnlyPlayer();
  // The monster takes a while to attack. Only the location, because comparing a whole map of the
  // Outlands over and over would hold up the server, which runs in the same process.
  await expect.poll(() => player.last('entered')?.location, { timeout: 4000 }).toBe(Location.town);
  await expect
    .poll(() => saved(me.character))
    .toMatchObject({ level: 3, xp: 50, points: 90, luck: 90 });
  await expect.poll(() => player.last('snapshot')?.hp).toBe(statsOf('mage', 3).hp);
  expect(onlyPlayer().isDead).toBe(false);
  expect(player.inbox.filter(({ t }) => t === 'died')).toEqual([
    {
      t: 'died',
      killer: { kind: Kind.drowner, level: 4 },
      lost: { points: 10, luck: 10 },
      left: { points: 90, luck: 90 },
      nemesis: { name: expect.any(String) as string, kills: 1 },
    },
  ]);
  // Before the place, so that the client knows why it is there.
  const order = player.inbox.map(({ t }) => t).filter((t) => t === 'died' || t === 'entered');
  expect(order).toEqual(['entered', 'died', 'entered']);
  // Told once is enough.
  await expect.poll(() => onlyPlayer().death).toBeNull();
});

/** Lets a monster next to the only player kill it with its next shot. */
function killOnlyPlayer() {
  const [instance] = app.world.instances;
  const player = onlyPlayer();
  player.hp = 0.001;
  const { x, y } = player;
  const home = { x: x + 1, y, kind: Kind.drowner, level: 4 };
  instance?.monsters.add(createMonster(1e6, home, new Set()));
}

test.each([
  ['closing the page', (ws: WebSocket) => ws.close(1001)],
  ['a made-up reason', (ws: WebSocket) => ws.close(4999)],
  ['pulling the plug', (ws: WebSocket) => ws.terminate()],
])('leaving in a fight does not avoid death: %s', async (_name, leave) => {
  const me = await addPlayer();
  const first = await play(me);
  await expect.poll(() => first.last('snapshot')).toBeDefined();
  onlyPlayer().combat = COMBAT_TICKS;
  leave(first.ws);
  await first.closed;
  await expect.poll(async () => (await get('/health')).body).toContain('"online":0');
  killOnlyPlayer();
  await expect.poll(() => saved(me.character)).toMatchObject({ luck: 90 });
  expect([...app.world.instances].map(({ location }) => location)).toEqual([Location.town]);

  // Whoever comes back soon still learns what happened.
  const second = await play(me);
  await expect.poll(() => second.last('died')).toMatchObject({ left: { luck: 90 } });
  await expect.poll(() => second.last('entered')).toMatchObject({ location: Location.town });
});

test('logging out in a fight does not avoid death', async () => {
  const me = await addPlayer();
  const player = await play(me);
  await expect.poll(() => player.last('snapshot')).toBeDefined();
  onlyPlayer().combat = COMBAT_TICKS;
  const url = `http://localhost:${port}/api/logout`;
  await fetch(url, { method: 'POST', headers: { cookie: me.cookie } });
  expect(await player.closed).toBe(CLOSE_LOGGED_OUT);
  killOnlyPlayer();
  await expect.poll(() => saved(me.character)).toMatchObject({ luck: 90 });
});

test('switching to another character in a fight leaves the first one in it', async () => {
  const me = await addPlayer();
  const first = await play(me);
  await expect.poll(() => first.last('snapshot')).toBeDefined();
  const fighter = onlyPlayer();
  fighter.combat = COMBAT_TICKS;
  const other = await play({ ...me, character: await addCharacter(me.account, 2) });
  await expect.poll(() => other.players()?.length).toBe(2);

  // Meanwhile the other one puts something in the chest they share.
  await db.query(
    `INSERT INTO items (definition, account_id, place, slot) VALUES ('ring-0', $1, 'storage', 0)`,
    [me.account],
  );
  const again = await play(me);
  await expect
    .poll(() => again.last('inventory')?.items)
    .toEqual([{ position: POSITIONS, item: 'ring-0' }]);
  expect(again.last('entered')?.self).toBe(first.last('entered')?.self);
  // The other one was not fighting, so it is gone.
  expect(onlyPlayer()).toBe(fighter);
});

/** The only player on the server, whose progress a test may change. */
const onlyPlayer = () => {
  const players = [...app.world.instances].flatMap(({ players }) => [...players]);
  expect(players).toHaveLength(1);
  return players[0] as (typeof players)[0];
};
const saved = async (character: number) => {
  const sql = `SELECT level, xp, points, luck, health_potions AS "healthPotions",
    mana_potions AS "manaPotions", deaths, bosses, last_place AS "lastPlace", coins, nemesis,
    unlocks, dye FROM characters WHERE id = $1`;
  return (await db.query(sql, [character])).rows[0];
};
const ADVANCED = {
  level: 7,
  xp: 234,
  points: 56.75,
  luck: 90,
  healthPotions: 5,
  manaPotions: 0,
  deaths: 3,
  bosses: [Kind['drowner-king'], Kind['well-bies']],
  lastPlace: 'Meadows',
  coins: 120,
  nemesis: {
    name: 'Gorzyn the Grim',
    kind: Kind.wolf,
    level: 6,
    x: 300.25,
    y: 511.5,
    kills: 2,
    stake: { points: 12.5, luck: 20 },
  },
  unlocks: ['dye-moss'],
  dye: 'moss',
};

test('after a server restart a character returns with its level, items and points', async () => {
  const me = await addPlayer();
  await db.query(
    `INSERT INTO items (definition, account_id, character_id, place, slot)
     VALUES ('staff-2', $1, $2, 'equipped', 0)`,
    [me.account, me.character],
  );
  const before = await play(me);
  await expect.poll(() => before.last('snapshot')).toBeDefined();
  const { quests } = onlyPlayer().progress;
  expect(quests.list).toHaveLength(3);
  expect(onlyPlayer().progress).toEqual({ ...newProgress(), quests });
  Object.assign(onlyPlayer().progress, ADVANCED);

  await app.close();
  expect(await before.closed).toBe(1012);
  expect(await saved(me.character)).toEqual(ADVANCED);
  await start();

  const after = await play(me);
  await expect.poll(() => after.last('snapshot')).toBeDefined();
  expect(onlyPlayer().progress).toEqual({ ...ADVANCED, quests, reward: [], newcomer: false });
  const items = 'SELECT definition, place, slot FROM items WHERE character_id = $1';
  expect((await db.query(items, [me.character])).rows).toEqual([
    { definition: 'staff-2', place: 'equipped', slot: 0 },
  ]);
  for (const player of [before, after])
    expect(player.last('inventory')?.items).toEqual([{ position: 0, item: 'staff-2' }]);
  expect(onlyPlayer().equipment.weapon?.id).toBe('staff-2');
});

test('a drunk elixir raises a stat, also after coming back', async () => {
  const me = await addPlayer();
  await db.query(
    `INSERT INTO items (definition, account_id, character_id, place, slot)
     VALUES ('elixir-hp', $1, $2, 'backpack', 0)`,
    [me.account, me.character],
  );
  const before = await play(me);
  await expect.poll(() => before.last('elixirs')?.elixirs.hp).toBe(0);
  const { hp } = statsOf('mage', 1);
  await expect.poll(() => before.last('snapshot')?.maxHp).toBe(hp);
  before.ws.send(encodeClientMessage({ t: 'drinkElixir', position: 4 }));
  await expect.poll(() => before.last('elixirs')?.elixirs.hp).toBe(1);
  expect(before.last('inventory')?.items).toEqual([]);
  await expect.poll(() => before.last('snapshot')?.maxHp).toBe(hp + ELIXIRS.hp.amount);

  await app.close();
  await start();
  const after = await play(me);
  await expect.poll(() => after.last('elixirs')?.elixirs.hp).toBe(1);
  await expect.poll(() => after.last('snapshot')?.maxHp).toBe(hp + ELIXIRS.hp.amount);
});

test('coins are shared by the characters of an account and outlive a deleted one', async () => {
  const me = await addPlayer();
  const friend = await addCharacter(me.account, 2);
  const first = await play(me);
  await expect.poll(() => first.last('coins')?.coins).toBe(0);
  grantCoins(onlyPlayer(), 30);
  await expect.poll(() => first.last('coins')?.coins).toBe(30);

  onlyPlayer().progress.unlocks = ['dye-moss'];
  // Not saved before the change of characters.
  const second = await play({ ...me, character: friend });
  await expect.poll(() => second.last('coins')?.coins).toBe(30);
  expect(second.last('unlocks')?.unlocks).toEqual(['dye-moss']);
  grantCoins(onlyPlayer(), 5);
  await expect.poll(() => second.last('coins')?.coins).toBe(35);

  const response = await fetch(`http://localhost:${port}/api/characters/delete`, {
    method: 'POST',
    headers: { cookie: me.cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ id: me.character, name: 'Oleg' }),
  });
  expect(response.status).toBe(204);
  await app.close();
  await start();
  const after = await play({ ...me, character: friend });
  await expect.poll(() => after.last('coins')?.coins).toBe(35);
  expect(after.last('unlocks')?.unlocks).toEqual(['dye-moss']);
});

test('a character left in a fight learns what another one has earned since', async () => {
  const me = await addPlayer();
  const first = await play(me);
  await expect.poll(() => first.last('coins')).toBeDefined();
  onlyPlayer().combat = 1e6;
  const second = await play({ ...me, character: await addCharacter(me.account, 2) });
  await expect.poll(() => second.last('coins')).toBeDefined();
  const [, other] = [...app.world.instances].flatMap(({ players }) => [...players]);
  if (!other) throw new Error('The second character is missing');
  grantCoins(other, 7);
  const back = await play(me);
  await expect.poll(() => back.last('coins')?.coins).toBe(7);
});

test('progress is saved at intervals, after important events and on leaving', async () => {
  await app.close();
  await start(50);
  const me = await addPlayer();
  let player = await play(me);
  await expect.poll(() => player.last('snapshot')).toBeDefined();
  onlyPlayer().progress.xp = 10;
  await expect.poll(() => saved(me.character)).toMatchObject({ xp: 10 });

  await app.close();
  await start();
  player = await play(me);
  await expect.poll(() => player.last('snapshot')).toBeDefined();
  onlyPlayer().progress.xp = 20;
  onlyPlayer().mustSave = true;
  await expect.poll(() => saved(me.character)).toMatchObject({ xp: 20 });

  onlyPlayer().progress.xp = 30;
  player.ws.close();
  await expect.poll(() => saved(me.character)).toMatchObject({ xp: 30 });
  expect(app.world.instances.size).toBe(0);
});

test('after a network drop the player continues in the same place', async () => {
  const me = await addPlayer();
  let player = await play(me);
  await expect.poll(() => player.last('snapshot')).toBeDefined();
  const self = player.last('entered')?.self;
  // The connection breaks, first without a goodbye and then noticed by the client.
  for (const drop of [() => player.ws.terminate(), () => player.ws.close(CLOSE_RECONNECTING)]) {
    const { x } = onlyPlayer();
    for (let i = 0; i < 5; i++) player.ws.send(right);
    await expect.poll(() => onlyPlayer().x).toBeGreaterThan(x + 1);
    const { x: reached } = onlyPlayer();
    onlyPlayer().progress.xp += 5;
    drop();
    await player.closed;
    player = await play(me);
    await expect.poll(() => player.last('snapshot')?.x).toBeGreaterThanOrEqual(reached);
    expect(player.last('entered')?.self).toBe(self);
  }
  expect(onlyPlayer().progress.xp).toBe(10);
});

test('an account plays in one window, the newest', async () => {
  const me = await addPlayer();
  const first = await play(me);
  await expect.poll(() => first.last('snapshot')).toBeDefined();
  onlyPlayer().progress.xp = 40;

  // The same character in another browser continues the same game.
  const second = await play({ ...me, cookie: await addSession(me.account, '1 day') });
  expect(await first.closed).toBe(CLOSE_REPLACED);
  await expect.poll(() => second.last('snapshot')).toBeDefined();
  expect(second.last('entered')?.self).toBe(first.last('entered')?.self);
  expect(onlyPlayer().progress.xp).toBe(40);

  // Another character of the account ends it, and nothing is lost.
  const third = await play({ ...me, character: await addCharacter(me.account, 2) });
  expect(await second.closed).toBe(CLOSE_REPLACED);
  await expect.poll(() => third.last('snapshot')).toBeDefined();
  expect(onlyPlayer().progress.xp).toBe(0);
  await expect.poll(() => saved(me.character)).toMatchObject({ xp: 40 });
});

test('joining from many windows at once leaves one player', async () => {
  const me = await addPlayer();
  const windows = await Promise.all(Array.from({ length: 5 }, () => connectAs(me.cookie, hello)));
  for (const { ws } of windows) ws.send(joinAs(me.character));
  const open = () => windows.filter(({ ws }) => ws.readyState === WebSocket.OPEN);
  await expect.poll(() => open().length).toBe(1);
  await expect.poll(() => open()[0]?.last('snapshot')).toBeDefined();
  onlyPlayer();
});

test('deleting a character whose player is disconnected removes it from the world', async () => {
  const me = await addPlayer();
  const player = await play(me);
  await expect.poll(() => player.last('snapshot')).toBeDefined();
  player.ws.terminate();
  await expect.poll(async () => (await get('/health')).body).toContain('"online":0');
  onlyPlayer();
  await fetch(`http://localhost:${port}/api/characters/delete`, {
    method: 'POST',
    headers: { cookie: me.cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ id: me.character, name: 'Oleg' }),
  });
  expect(app.world.instances.size).toBe(0);
});

test('a flood of requests neither duplicates an item nor loses it', async () => {
  const me = await addPlayer();
  const player = await play(me);
  await expect.poll(() => player.last('drops')).toEqual({ t: 'drops', drops: [] });
  const [instance] = app.world.instances;
  const owner = onlyPlayer();
  instance?.drop(owner, owner, itemFor('mage', 'ring', 3, 'rare'));
  await expect.poll(() => player.last('drops')?.drops).toHaveLength(1);

  const { id = 0 } = player.last('drops')?.drops[0] ?? {};
  for (let i = 0; i < 200; i++) {
    player.ws.send(encodeClientMessage({ t: 'pickUp', drop: id }));
    player.ws.send(encodeClientMessage({ t: 'moveItem', from: 4, to: 3 }));
    player.ws.send(encodeClientMessage({ t: 'dropItem', position: 3 }));
    player.ws.send(encodeClientMessage({ t: 'swapDrop', drop: id, position: 5 }));
    // Whatever lies there has a new number after each drop.
    const next = owner.drops[0]?.id;
    if (next) player.ws.send(encodeClientMessage({ t: 'pickUp', drop: next }));
    if (i % 20 === 0) await new Promise((r) => setTimeout(r, 10));
  }
  const stored = async () =>
    (await db.query('SELECT id FROM items WHERE character_id = $1', [me.character])).rows.length;
  await expect.poll(async () => (await stored()) + owner.drops.length).toBe(1);
  expect(player.ws.readyState).toBe(WebSocket.OPEN);
});

test('an item on the ground changes places with an equipped one', async () => {
  const me = await addPlayer();
  const player = await play(me);
  await expect.poll(() => player.last('drops')).toBeDefined();
  const [instance] = app.world.instances;
  const owner = onlyPlayer();
  const at = { x: owner.x + 1, y: owner.y };
  const swap = async (tier: number) => {
    instance?.drop(owner, at, itemFor('mage', 'ring', tier, 'basic'));
    const drop = owner.drops.at(-1)?.id ?? 0;
    player.ws.send(encodeClientMessage({ t: 'swapDrop', drop, position: 3 }));
    await expect
      .poll(() => player.last('inventory')?.items)
      .toEqual([{ position: 3, item: `ring-${tier}` }]);
  };
  await swap(1);
  expect(owner.drops).toEqual([]);
  // Also when nothing more fits on the ground, and nothing else disappears from there.
  for (let i = 1; i < MAX_DROPS; i++) instance?.drop(owner, at, ELIXIRS.hp);
  await swap(2);
  expect(owner.drops).toHaveLength(MAX_DROPS);
  expect(owner.drops.at(-1)).toMatchObject({ ...at, item: { id: 'ring-1' } });
  expect(owner.equipment.ring?.tier).toBe(2);
});

test('leaving right after picking up an item keeps it', async () => {
  const me = await addPlayer();
  let player = await play(me);
  await expect.poll(() => player.last('drops')).toBeDefined();
  const [instance] = app.world.instances;
  instance?.drop(onlyPlayer(), onlyPlayer(), itemFor('mage', 'ring', 0, 'basic'));
  const [drop] = onlyPlayer().drops;
  player.ws.send(encodeClientMessage({ t: 'pickUp', drop: drop?.id ?? 0 }));
  player.ws.close();
  await player.closed;
  player = await play(me);
  await expect
    .poll(() => player.last('inventory')?.items)
    .toEqual([{ position: 4, item: 'ring-0' }]);
  expect(player.last('drops')?.drops).toEqual([]);
});

test('the chest is shared by the characters of an account, but only in the vault', async () => {
  await app.close();
  await start(undefined, Location.town);
  const me = await addPlayer();
  let player = await play(me);
  await expect.poll(() => player.last('drops')).toBeDefined();
  const [town] = app.world.instances;
  town?.drop(onlyPlayer(), onlyPlayer(), itemFor('mage', 'ring', 0, 'basic'));
  const [drop] = onlyPlayer().drops;
  player.ws.send(encodeClientMessage({ t: 'pickUp', drop: drop?.id ?? 0 }));
  await expect
    .poll(() => player.last('inventory')?.items)
    .toEqual([{ position: 4, item: 'ring-0' }]);

  // Not from the town. The answer still comes, with nothing changed.
  const before = player.inbox.filter(({ t }) => t === 'inventory').length;
  player.ws.send(encodeClientMessage({ t: 'moveItem', from: 4, to: POSITIONS }));
  await expect
    .poll(() => player.inbox.filter(({ t }) => t === 'inventory').length)
    .toBe(before + 1);
  expect(player.last('inventory')?.items).toEqual([{ position: 4, item: 'ring-0' }]);

  Object.assign(onlyPlayer(), VAULT_DOOR);
  player.ws.send(interact);
  await expect.poll(() => player.last('entered')).toMatchObject({ location: Location.vault });
  player.ws.send(arrived);
  player.ws.send(encodeClientMessage({ t: 'moveItem', from: 4, to: POSITIONS }));
  await expect
    .poll(() => player.last('inventory')?.items)
    .toEqual([{ position: POSITIONS, item: 'ring-0' }]);
  player.ws.close();
  await player.closed;

  const other = await addCharacter(me.account, 2);
  player = await play({ ...me, character: other });
  await expect
    .poll(() => player.last('inventory')?.items)
    .toEqual([{ position: POSITIONS, item: 'ring-0' }]);
});

const interact = encodeClientMessage({ t: 'interact' });
const teleport = encodeClientMessage({ t: 'teleport' });
const arrived = encodeClientMessage({ t: 'arrived' });
const WELL = { x: 24.5, y: 17.5 };
const VAULT_DOOR = { x: 17.5, y: 17.5 };

test('a journey through the well and back keeps the connection and the character', async () => {
  await app.close();
  await start(undefined, Location.town);
  const me = await addPlayer();
  const player = await play(me);
  await expect.poll(() => player.last('entered')).toMatchObject({ location: Location.town });
  const self = player.last('entered')?.self;
  Object.assign(onlyPlayer().progress, ADVANCED);

  // Too far from the well.
  player.ws.send(interact);
  player.ws.send(right);
  await expect.poll(() => player.last('snapshot')?.steps).toBe(1);
  expect(player.last('entered')).toMatchObject({ location: Location.town });

  Object.assign(onlyPlayer(), WELL);
  player.ws.send(interact);
  await expect.poll(() => player.last('entered')).toMatchObject({ location: Location.outlands });
  expect(player.last('entered')?.self).toBe(self);
  expect(app.world.instances.size).toBe(1);
  // A journey is too important to wait for the next save.
  await expect.poll(() => saved(me.character)).toEqual(ADVANCED);

  onlyPlayer().hp = 10;
  player.ws.send(teleport);
  await expect.poll(() => player.last('snapshot')?.teleport).toBeGreaterThan(0);
  await expect
    .poll(() => player.last('entered'), { timeout: 3000 })
    .toMatchObject({ location: Location.town, self });
  expect(onlyPlayer().hp).toBeGreaterThan(10);
  // Whether the arrival is saved yet decides where the character was seen last.
  expect(onlyPlayer().progress).toMatchObject({
    ...ADVANCED,
    lastPlace: expect.any(String) as string,
  });
  expect(player.ws.readyState).toBe(WebSocket.OPEN);
});

test('actions sent before the client learned about a journey are ignored', async () => {
  answers = false;
  const player = await play(await addPlayer());
  await expect.poll(() => player.last('entered')).toBeDefined();
  player.ws.send(right);
  player.ws.send(shoot);
  player.ws.send(teleport);
  player.ws.send(interact);
  player.ws.send(arrived);
  player.ws.send(right);
  await expect.poll(() => player.last('snapshot')?.steps).toBe(1);
  const { tick = 0 } = player.last('snapshot') ?? {};
  await expect.poll(() => player.last('snapshot')?.tick).toBeGreaterThan(tick + 2);
  expect(player.last('snapshot')).toMatchObject({ steps: 1, teleport: 0 });
});

test('a teleport finishes while its player is disconnected', async () => {
  const me = await addPlayer();
  let player = await play(me);
  await expect.poll(() => player.last('snapshot')).toBeDefined();
  player.ws.send(teleport);
  await expect.poll(() => player.last('snapshot')?.teleport).toBeGreaterThan(0);
  player.ws.terminate();
  const location = () => [...app.world.instances].map((instance) => instance.location);
  await expect.poll(location, { timeout: 3000 }).toEqual([Location.town]);

  player = await play(me);
  await expect.poll(() => player.last('entered')).toMatchObject({ location: Location.town });
  player.ws.send(right);
  await expect.poll(() => player.last('snapshot')?.steps).toBe(1);
});

test('a party gathers in town, meets in the Outlands and learns when it is over', async () => {
  await app.close();
  await start(undefined, Location.town);
  const first = await addPlayer();
  let a = await play(first);
  const b = await connect(hello, joinAs);
  const id = (player: typeof b) => player.last('entered')?.self ?? 0;
  await expect.poll(() => a.last('players')?.players).toHaveLength(2);
  await expect.poll(() => b.last('entered')).toBeDefined();
  expect(a.last('players')?.players).toContainEqual({ id: id(b), name: 'Oleg', dye: null });

  a.ws.send(encodeClientMessage({ t: 'invite', player: id(b) }));
  await expect.poll(() => b.last('party')?.invitations).toEqual([{ id: id(a), name: 'Oleg' }]);
  expect(a.last('party')?.invited).toEqual([id(b)]);
  b.ws.send(encodeClientMessage({ t: 'acceptInvitation', player: id(a) }));
  await expect.poll(() => a.last('party')?.members).toMatchObject([{ id: id(b), isHere: true }]);

  const [town] = app.world.instances;
  for (const player of town?.players ?? []) Object.assign(player, WELL);
  a.ws.send(interact);
  await expect
    .poll(() => b.last('party')?.members)
    .toMatchObject([{ id: id(a), location: Location.outlands, isHere: false }]);
  b.ws.send(interact);
  await expect
    .poll(() => b.last('party')?.members)
    .toMatchObject([{ id: id(a), location: Location.outlands, isHere: true }]);

  // Someone who refreshes the page comes back to the same party.
  a.ws.close(1001);
  await a.closed;
  a = await play(first);
  await expect.poll(() => a.last('party')?.members).toMatchObject([{ id: id(b), isHere: true }]);
  expect(b.last('party')?.members).toMatchObject([{ id: id(a), isHere: true }]);

  await logOut(first);
  await expect.poll(() => b.last('party')?.members).toEqual([]);
  expect(b.last('players')?.players).toEqual([{ id: id(b), name: 'Oleg', dye: null }]);
});

const logOut = ({ cookie }: { cookie: string }) =>
  fetch(`http://localhost:${port}/api/logout`, { method: 'POST', headers: { cookie } });

/** A new player in a dungeon of the Blacklands whose boss has just left a reward. */
async function winReward() {
  const me = await addPlayer();
  const player = await play(me);
  await expect.poll(() => player.last('snapshot')).toBeDefined();
  const [outlands] = app.world.instances;
  outlands?.monsters.clear();
  outlands?.open(Location.bottom, onlyPlayer(), Infinity);
  player.ws.send(interact);
  const dungeon = () =>
    [...app.world.instances].find(({ location }) => location === Location.bottom);
  await expect.poll(() => dungeon()?.players.size).toBe(1);
  await expect.poll(() => player.last('entered')?.location).toBe(Location.bottom);
  const winner = onlyPlayer();
  const boss = [...(dungeon()?.monsters ?? [])].find(({ home }) => home.isBoss);
  if (!boss) throw new Error('No boss');
  boss.attackers.add(winner);
  await expect
    .poll(() => {
      Object.assign(boss, { wait: 1000, hp: 1, phase: 9 });
      Object.assign(winner, { x: boss.x, y: boss.y + 2, hp: 1e6 });
      player.ws.send(encodeClientMessage({ t: 'shoot', angle: -Math.PI / 2 }));
      return winner.progress.reward.length;
    })
    .toBeGreaterThan(1);
  const reward = winner.progress.reward.map(({ id }) => id).sort();
  await expect.poll(() => heldBy(me.character)).toEqual(reward);
  winner.combat = 0;
  return { me, player, winner, reward };
}

const heldBy = async (character: number) => {
  const { rows } = await db.query('SELECT reward FROM characters WHERE id = $1', [character]);
  return (rows as [{ reward: { id: string }[] }])[0].reward.map(({ id }) => id).sort();
};
const itemsOf = async (character: number) => {
  const { rows } = await db.query('SELECT id FROM items WHERE character_id = $1', [character]);
  return (rows as { id: string }[]).map(({ id }) => id).sort();
};
const onGround = () =>
  onlyPlayer()
    .drops.map(({ itemId }) => itemId)
    .sort();

test('refreshing the page after a boss continues in the same dungeon with the reward', async () => {
  const { me, player, winner, reward } = await winReward();
  player.ws.close(1001);
  await player.closed;
  await expect.poll(() => winner.isAway).toBe(true);
  const again = await play(me);
  await expect.poll(() => again.last('entered')?.location).toBe(Location.bottom);
  expect(onlyPlayer()).toBe(winner);
  expect(winner.isAway).toBe(false);
  await expect.poll(() => again.last('descent')?.reward).toHaveLength(reward.length);
});

test('a player who does not come back finds the whole reward in the next game', async () => {
  const timers = vi.spyOn(globalThis, 'setTimeout');
  const { me, player, reward } = await winReward();
  player.ws.close(1001);
  await player.closed;
  const wait = () => timers.mock.calls.find(([, ms]) => ms === 120_000)?.[0] as () => void;
  await expect.poll(wait).toBeDefined();
  wait()();
  timers.mockRestore();
  expect(app.world.instances.size).toBe(0);

  await play(me);
  await expect.poll(() => app.world.instances.size).toBe(1);
  expect(onGround()).toEqual(reward);
});

test('logging out after a boss keeps the reward, and before the next one half of it', async () => {
  const { me, winner, reward } = await winReward();
  await logOut(me);
  await expect.poll(() => app.world.instances.size).toBe(0);
  const cookie = await addSession(me.account, '1 day');
  const player = await play({ ...me, cookie });
  await expect.poll(() => app.world.instances.size).toBe(1);
  expect(onGround()).toEqual(reward);
  expect(winner.progress.reward).toHaveLength(reward.length);
  player.ws.close();
  await player.closed;

  const second = await winReward();
  const [dungeon] = [...app.world.instances].filter(({ descent }) => descent);
  if (dungeon) dungeon.isCleared = false;
  await logOut(second.me);
  await expect
    .poll(() => heldBy(second.me.character))
    .toHaveLength(Math.floor(second.reward.length / 2));
});

test('after a server restart the reward is there once, however often the game ends', async () => {
  const { me, reward } = await winReward();
  // Also with the next boss still alive.
  for (const instance of app.world.instances) instance.isCleared = false;
  const restart = async () => {
    await app.close();
    await start(undefined, Location.town);
    const player = await play(me);
    await expect.poll(() => player.last('drops')).toBeDefined();
    return player;
  };
  let player = await restart();
  expect(onGround()).toEqual(reward);
  player = await restart();
  expect(onGround()).toEqual(reward);

  // One is picked up, but the server stops before it notes that down.
  const [first, ...others] = reward;
  const drop = onlyPlayer().drops.find(({ itemId }) => itemId === first)?.id ?? 0;
  player.ws.send(encodeClientMessage({ t: 'pickUp', drop }));
  await expect.poll(() => itemsOf(me.character)).toEqual([first]);
  await expect.poll(() => heldBy(me.character)).toEqual(others);
  const { rows } = await db.query('SELECT id, definition AS item FROM items WHERE id = $1', [
    first,
  ]);
  await app.close();
  const undo = `UPDATE characters SET reward = reward || $2::jsonb WHERE id = $1`;
  await db.query(undo, [me.character, JSON.stringify(rows)]);
  // Not even if it is gone by now.
  await db.query('DELETE FROM items WHERE id = $1', [first]);
  await start(undefined, Location.town);
  player = await play(me);
  await expect.poll(() => player.last('drops')).toBeDefined();
  expect(onGround()).toEqual(others);

  for (const { id } of onlyPlayer().drops) {
    const before = (await itemsOf(me.character)).length;
    player.ws.send(encodeClientMessage({ t: 'pickUp', drop: id }));
    await expect.poll(async () => (await itemsOf(me.character)).length).toBe(before + 1);
    await expect.poll(() => onlyPlayer().drops.some((left) => left.id === id)).toBe(false);
  }
  expect(await itemsOf(me.character)).toEqual(others);
  await expect.poll(() => heldBy(me.character)).toEqual([]);
  player = await restart();
  expect(onGround()).toEqual([]);
  expect(await itemsOf(me.character)).toEqual(others);
});

const makeAdmin = (account: number) =>
  db.query("UPDATE accounts SET role = 'admin' WHERE id = $1", [account]);
const immortal = encodeClientMessage({ t: 'admin', order: 'immortal', value: 1 });

test('an admin gets the panel and what they ask for', async () => {
  const player = await addPlayer();
  await makeAdmin(player.account);
  const client = await play(player);
  await expect.poll(() => client.last('admin')).toEqual({ t: 'admin', isImmortal: false });
  client.ws.send(immortal);
  await expect.poll(() => client.last('admin')?.isImmortal).toBe(true);

  client.ws.send(encodeClientMessage({ t: 'admin', order: 'stats', value: 1 }));
  await expect.poll(() => client.last('snapshot')?.level).toBe(50);
  await expect.poll(() => client.last('elixirs')?.elixirs.mana).toBe(22);
  const { maxHp } = client.last('snapshot') ?? {};
  await expect.poll(() => client.last('snapshot')?.hp).toBe(maxHp);

  client.ws.send(encodeClientMessage({ t: 'admin', order: 'give', value: 0 }));
  await expect.poll(() => client.last('inventory')?.items.length).toBe(1);

  client.ws.send(encodeClientMessage({ t: 'admin', order: 'boss', value: Location.crypt }));
  await expect.poll(() => client.last('entered')?.location).toBe(Location.crypt);
});

test('a player who gives orders like an admin is disconnected, and nothing happens', async () => {
  const player = await addPlayer();
  const client = await play(player);
  await expect.poll(() => client.last('snapshot')).toBeDefined();
  client.ws.send(encodeClientMessage({ t: 'admin', order: 'level', value: 50 }));
  expect(await client.closed).toBe(1008);
  expect(client.last('admin')).toBeUndefined();

  const again = await play(player);
  await expect.poll(() => again.last('snapshot')?.level).toBe(1);
});
