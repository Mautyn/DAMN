import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { AccountInfo } from '@damn/shared';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { clientAddress, createAccounts } from './accounts.js';
import { migrate } from './db/migrate.js';
import { openPglite } from './db/open.js';
import { Limiter } from './limiter.js';
import type { Mail, Mailer } from './mailer.js';

const db = await openPglite('memory://');
let accounts: ReturnType<typeof createAccounts>;
let mails: Mail[];
let ended: string[];
let deleted: number[];
const mailer: Mailer = { site: 'https://game.example', send: async (mail) => mails.push(mail) };
const server = createServer((req, res) => void accounts.handle(req.url ?? '', req, res));
let origin: string;

beforeAll(async () => {
  await migrate(db);
  await new Promise<void>((r) => server.listen(0, r));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});
beforeEach(async () => {
  mails = [];
  ended = [];
  deleted = [];
  start(mailer);
  await db.query('DELETE FROM accounts');
});
afterAll(async () => {
  server.close();
  await db.close();
});

function start(sender: Mailer | null) {
  accounts = createAccounts(db, sender, {
    onSessionEnd: (session) => ended.push(session),
    onCharacterDelete: (id) => deleted.push(id),
  });
}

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

/** A request of a logged-in browser. */
const as = (cookie: string | null, action: string, body: unknown = {}) =>
  post(action, body, { ...json, cookie: cookie?.split(';')[0] ?? '' });
const info = async (cookie: string | null) => {
  const response = await fetch(`${origin}/api/account`, {
    headers: { cookie: cookie?.split(';')[0] ?? '' },
  });
  return { status: response.status, body: (await response.json()) as AccountInfo };
};
/** Waits for an email, which is sent after the response, and returns the secret of its link. */
async function receive(purpose: string, to: string) {
  const find = () => mails.find((mail) => mail.to === to && mail.text.includes(`/#${purpose}=`));
  await vi.waitFor(() => expect(find()).toBeDefined());
  const mail = find() as Mail;
  mails = mails.filter((other) => other !== mail);
  return new RegExp(`https://game.example/#${purpose}=([\\w-]{43})\\n`).exec(mail.text)?.[1];
}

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
  ['a common password', { password: 'Password123!' }, 'easy to guess'],
  ['a password of digits', { password: '19901224' }, 'easy to guess'],
  ['a password with one letter', { password: 'aaaaaaaaaa' }, 'easy to guess'],
  ['the email as the password', { password: 'ann@example.com' }, 'easy to guess'],
  ['two emails in one', { email: 'eve@example.com,ann@example.com' }, 'email'],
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

test('confirms an email address with the link sent to it', async () => {
  const { cookie } = await post('register', ann);
  expect((await info(cookie)).body).toEqual({
    email: ann.email,
    emailConfirmed: false,
    nickname: 'Ann',
    role: 'player',
    otherSessions: 0,
    canSendEmail: true,
  });
  const token = await receive('confirm', ann.email);
  expect((await post('reset', { token, password: 'battery staple' })).status).toBe(400);
  expect((await post('confirm', { token })).status).toBe(204);
  expect((await info(cookie)).body.emailConfirmed).toBe(true);
  expect((await post('confirm', { token: 'x' })).status).toBe(400);
});

test('a forgotten password can be replaced once with the link', async () => {
  const { cookie } = await post('register', ann);
  expect((await post('forgot', { email: 'ANN@example.com' })).status).toBe(204);
  const token = await receive('reset', ann.email);
  expect((await post('confirm', { token })).status).toBe(400);
  // A refused password does not use the link up.
  expect((await post('reset', { token, password: 'password1' })).status).toBe(400);
  const password = 'battery staple';
  const { status, cookie: fresh } = await post('reset', { token, password });
  expect(status).toBe(204);
  expect((await info(fresh)).body.emailConfirmed).toBe(true);
  // Whoever was logged in with the old password is not any more.
  expect((await info(cookie)).status).toBe(401);
  expect(ended).toHaveLength(1);
  expect((await post('reset', { token, password })).status).toBe(400);
  expect((await post('login', ann)).status).toBe(401);
  expect((await post('login', { ...ann, password })).status).toBe(204);
});

test('a link expires', async () => {
  await post('register', ann);
  await post('forgot', ann);
  const token = await receive('reset', ann.email);
  await db.query('UPDATE account_tokens SET expires_at = now()');
  expect((await post('reset', { token, password: 'battery staple' })).status).toBe(400);
});

test('asking for a link does not tell whether an address has an account', async () => {
  expect(await post('forgot', { email: 'nobody@example.com' })).toMatchObject({ status: 204 });
  for (let i = 0; i < 4; i++) await post('forgot', { email: 'nobody@example.com' });
  expect((await post('forgot', { email: 'nobody@example.com' })).status).toBe(429);
  expect(mails).toEqual([]);
  start(null);
  expect((await post('forgot', { email: 'nobody@example.com' })).status).toBe(503);
});

test('changing the password needs the old one and logs other browsers out', async () => {
  const { cookie } = await post('register', ann);
  const { cookie: other } = await post('login', ann);
  await post('forgot', ann);
  const token = await receive('reset', ann.email);
  expect((await info(cookie)).body.otherSessions).toBe(1);

  const newPassword = 'battery staple';
  const change = (password: string, wanted = newPassword) =>
    as(cookie, 'account/password', { password, newPassword: wanted });
  expect((await as(null, 'account/password', { password: ann.password })).status).toBe(401);
  expect((await change('wrong')).status).toBe(403);
  expect((await change('')).status).toBe(403);
  expect((await change(ann.password, 'short')).status).toBe(400);
  expect((await info(other)).status).toBe(200);
  expect((await change(ann.password)).status).toBe(204);
  expect((await info(cookie)).body.otherSessions).toBe(0);
  expect((await info(other)).status).toBe(401);
  expect(ended).toHaveLength(1);
  expect((await post('login', ann)).status).toBe(401);
  // An older link would let a thief back in.
  expect((await post('reset', { token, password: 'another one' })).status).toBe(400);
});

test('the current password cannot be found out by trying', async () => {
  const { cookie } = await post('register', ann);
  const attempt = async () => (await as(cookie, 'account/delete', { password: 'x' })).status;
  for (let i = 0; i < 10; i++) expect(await attempt()).toBe(403);
  expect(await attempt()).toBe(429);
});

test('a new email address has to be confirmed, and the old one gets a warning', async () => {
  await post('register', { ...ann, email: 'bob@example.com', nickname: 'Bob' });
  const { cookie } = await post('register', ann);
  const old = await receive('confirm', ann.email);
  await post('confirm', { token: old });

  const change = (email: string, password = ann.password) =>
    as(cookie, 'account/email', { email, password });
  expect((await change('new@example.com', 'wrong')).status).toBe(403);
  expect((await change('BOB@example.com')).status).toBe(409);
  expect((await change('new')).status).toBe(400);
  expect((await change('new@example.com')).status).toBe(204);
  expect((await info(cookie)).body).toMatchObject({
    email: 'new@example.com',
    emailConfirmed: false,
  });
  await vi.waitFor(() =>
    expect(mails).toContainEqual(
      expect.objectContaining({ to: ann.email, text: expect.stringContaining('new@example.com') }),
    ),
  );
  // The link to the old address does not confirm the new one.
  expect((await post('confirm', { token: old })).status).toBe(400);
  const token = await receive('confirm', 'new@example.com');
  expect((await post('confirm', { token })).status).toBe(204);
  expect((await info(cookie)).body.emailConfirmed).toBe(true);
});

test('logs out all other browsers, but nobody else', async () => {
  const { cookie: bob } = await post('register', {
    ...ann,
    email: 'bob@example.com',
    nickname: 'Bob',
  });
  const { cookie } = await post('register', ann);
  const { cookie: other } = await post('login', ann);
  expect((await as(cookie, 'account/logout-others')).status).toBe(204);
  expect((await info(cookie)).status).toBe(200);
  expect((await info(other)).status).toBe(401);
  expect((await info(bob)).status).toBe(200);
});

test('deletes an account with everything in it', async () => {
  const { cookie } = await post('register', ann);
  await receive('confirm', ann.email);
  const { rows } = await db.query(
    `INSERT INTO characters (account_id, slot, class) SELECT id, 1, 'mage' FROM accounts
     RETURNING id`,
  );
  expect((await as(cookie, 'account/delete', { password: 'wrong' })).status).toBe(403);
  const { status, cookie: cleared } = await as(cookie, 'account/delete', ann);
  expect(status).toBe(204);
  expect(cleared).toContain('Max-Age=0');
  expect(deleted).toEqual((rows as { id: number }[]).map(({ id }) => id));
  expect(ended).toHaveLength(1);
  for (const table of ['accounts', 'sessions', 'characters', 'account_tokens'])
    expect((await db.query(`SELECT * FROM ${table}`)).rows).toEqual([]);
});

test('an admin is recognised', async () => {
  const { cookie } = await post('register', ann);
  await db.query("UPDATE accounts SET role = 'admin'");
  expect((await info(cookie)).body.role).toBe('admin');
  const headers = { cookie: cookie?.split(';')[0] };
  expect(await accounts.authenticate({ headers } as never)).toMatchObject({ role: 'admin' });
});
