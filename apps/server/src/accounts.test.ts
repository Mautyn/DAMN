import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { clientAddress, createAccounts } from './accounts.js';
import { migrate } from './db/migrate.js';
import { openPglite } from './db/pglite.js';
import { Limiter } from './limiter.js';

const db = await openPglite('memory://');
let accounts: ReturnType<typeof createAccounts>;
const server = createServer((req, res) => void accounts.handle(req.url ?? '', req, res));
let origin: string;

beforeAll(async () => {
  await migrate(db);
  await new Promise<void>((r) => server.listen(0, r));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});
beforeEach(async () => {
  accounts = createAccounts(db, () => {});
  await db.query('DELETE FROM accounts');
});
afterAll(async () => {
  server.close();
  await db.close();
});

const json = { 'content-type': 'application/json' };
const post = async (action: string, body: unknown, headers: Record<string, string> = json) => {
  const response = await fetch(`${origin}/api/${action}`, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    error: text && (JSON.parse(text) as { error: string }).error,
    cookie: response.headers.get('set-cookie'),
  };
};
const ann = { email: 'Ann@example.com', nickname: 'Ann', password: 'correct horse' };

test('stores neither the password nor the token', async () => {
  const { status, cookie } = await post('register', ann);
  expect(status).toBe(204);
  expect(cookie).toMatch(
    /^__Host-session=[\w-]{43}; Max-Age=2592000; Path=\/; HttpOnly; Secure; SameSite=Strict$/,
  );
  const token = cookie?.match(/=([\w-]+)/)?.[1] ?? '';
  const { rows } = await db.query('SELECT * FROM accounts JOIN sessions ON account_id = id');
  expect(rows).toHaveLength(1);
  expect(rows).toMatchObject([
    { password_hash: expect.stringMatching(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/) },
  ]);
  const [{ token_hash: hash }] = rows as [{ token_hash: Uint8Array }];
  expect(Buffer.from(hash).toString()).not.toContain(token);
  expect(hash).toHaveLength(32);
});

test('logs in with the right password only, whatever the case of the email', async () => {
  await post('register', ann);
  expect((await post('login', { ...ann, email: 'ANN@example.com' })).cookie).toBeTruthy();
  const wrong = { status: 401, error: 'Wrong email or password.', cookie: null };
  expect(await post('login', { ...ann, password: 'Correct horse' })).toEqual(wrong);
  expect(await post('login', { ...ann, password: '' })).toEqual(wrong);
  expect(await post('login', { ...ann, email: 'bob@example.com' })).toEqual(wrong);
  expect(await post('login', { ...ann, email: '\0' })).toEqual(wrong);
});

test('an email and a nickname belong to one account', async () => {
  await post('register', ann);
  expect(
    await post('register', { ...ann, email: 'ann@EXAMPLE.com', nickname: 'Bob' }),
  ).toMatchObject({ status: 409, error: 'This email address is already taken.' });
  expect(await post('register', { ...ann, email: 'b@example.com', nickname: 'ANN' })).toMatchObject(
    {
      status: 409,
      error: 'This nickname is already taken.',
    },
  );
});

test('two registrations at once create one account', async () => {
  const results = await Promise.all([post('register', ann), post('register', ann)]);
  expect(results.map((r) => r.status).sort()).toEqual([204, 409]);
});

test.each([
  ['an email without a domain', { email: 'ann' }, 'email'],
  ['a short nickname', { nickname: 'ab' }, 'nickname'],
  ['a nickname with spaces inside', { nickname: 'a b c' }, 'nickname'],
  ['a short password', { password: '1234567' }, 'password'],
  ['a password that is not text', { password: 12345678 }, 'password'],
])('refuses %s', async (_, change, reason) => {
  const { status, error } = await post('register', { ...ann, ...change });
  expect(status).toBe(400);
  expect(error).toContain(reason);
});

test('refuses requests that our client never sends', async () => {
  expect((await post('login', ann, { 'content-type': 'text/plain' })).status).toBe(415);
  expect((await post('login', '{')).status).toBe(400);
  expect((await post('login', 'null')).status).toBe(401);
  expect((await post('login', { email: 'x'.repeat(5000) })).status).toBe(413);
  expect((await post('delete', {})).status).toBe(404);
  expect((await fetch(`${origin}/api/login`)).status).toBe(405);
});

test('limits attempts per address', async () => {
  // Refused only after being counted, and without hashing a password, which is slow.
  const from = (ip: string) => post('login', '', { 'x-forwarded-for': ip });
  for (let i = 0; i < 30; i++) expect((await from('1.1.1.1')).status).toBe(415);
  expect((await from('1.1.1.1')).status).toBe(429);
  // The first address is whatever the client claims.
  expect((await from('2.2.2.2, 1.1.1.1')).status).toBe(429);
  expect((await from('2.2.2.2')).status).toBe(415);
});

test('a limiter starts over after its window', () => {
  const limiter = new Limiter(1, 1000);
  expect([limiter.take('a', 0), limiter.take('a', 999), limiter.take('b', 999)]).toEqual([
    true,
    false,
    true,
  ]);
  expect(limiter.take('a', 1000)).toBe(true);
});

test.each([
  ['1.2.3.4', '1.2.3.4'],
  ['::ffff:1.2.3.4', '::ffff:1.2.3.4'],
  ['2001:db8:1:2:3:4:5:6', '2001:db8:1:2'],
  ['2001:db8::1', '2001:db8:0:0'],
  ['::1', '0:0:0:0'],
])('counts %s as %s', (address, key) => {
  const socket = { remoteAddress: address } as never;
  expect(clientAddress({ headers: {}, socket })).toBe(key);
});
