import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { checkProposal, type Plan } from '@damn/shared';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import type { Session } from './accounts.js';
import { migrate } from './db/migrate.js';
import { openPglite } from './db/open.js';
import { createPlan } from './plan.js';
import { PLAN_TASKS } from './planTasks.js';

const db = await openPglite('memory://');
let handle: ReturnType<typeof createPlan>['handle'];
const server = createServer((req, res) => void handle(req.url ?? '', req, res));
let origin: string;
let ann: Session;
let bob: Session;
let admin: Session;

beforeAll(async () => {
  await migrate(db);
  const { rows } = await db.query(`
    INSERT INTO accounts (email, nickname, password_hash)
    VALUES ('a@example.com', 'Ann', 'x'), ('b@example.com', 'Bob', 'x'), ('c@example.com', 'Cy', 'x')
    RETURNING id
  `);
  [ann, bob, admin] = (rows as { id: number }[]).map(({ id }, i) => ({
    id: 'session',
    accountId: id,
    role: i === 2 ? 'admin' : 'player',
  })) as [Session, Session, Session];
  await new Promise<void>((r) => server.listen(0, r));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});
beforeEach(async () => {
  // Starts the limits over. The x-session header stands in for the cookie.
  ({ handle } = createPlan(db, async (req) => {
    const session = req.headers['x-session'];
    return session ? (JSON.parse(String(session)) as Session) : null;
  }));
  await db.query('DELETE FROM proposals; DELETE FROM plan_reactions');
});
afterAll(async () => {
  server.close();
  await db.close();
});

const headers = (session?: Session) => ({
  'content-type': 'application/json',
  ...(session && { 'x-session': JSON.stringify(session) }),
});
const read = async (session?: Session) =>
  (await (await fetch(`${origin}/api/plan`, { headers: headers(session) })).json()) as Plan;
const cardOf = async (id: string, session?: Session) =>
  (await read(session)).cards.find((card) => card.id === id);
const post = (path: string, body: object, session?: Session) =>
  fetch(`${origin}/api/plan${path}`, {
    method: 'POST',
    headers: headers(session),
    body: JSON.stringify(body),
  });
async function propose(session: Session, title = 'More wells', text = '') {
  const response = await post('', { title, text }, session);
  expect(response.status).toBe(201);
  return ((await response.json()) as { id: string }).id;
}

test('the tasks of the team are valid and have IDs of their own', () => {
  expect(new Set(PLAN_TASKS.map(({ id }) => id)).size).toBe(PLAN_TASKS.length);
  for (const { id, title, text } of PLAN_TASKS) {
    // A proposal has "p" and a number.
    expect(id).toMatch(/^[a-z]+(-[a-z0-9]+)+$|^[a-z]+$/);
    expect([id, checkProposal(title, text)]).toEqual([id, null]);
  }
});

test('anyone can read the board, but only players change it', async () => {
  const id = await propose(ann);
  const { role, cards } = await read();
  expect(role).toBe('guest');
  expect(cards).toHaveLength(PLAN_TASKS.length + 1);
  for (const [path, body] of [
    ['', { title: 'More wells', text: '' }],
    ['/react', { card: id, reaction: 'like' }],
    ['/move', { card: id, status: 'done' }],
    ['/delete', { card: id }],
  ] as const)
    expect((await post(path, body)).status).toBe(401);
});

test('a proposal is shown to everyone with its author', async () => {
  const id = await propose(ann, '  More\n wells ', ' Two\nlines\0 ');
  const expected = { status: 'proposed', title: 'More wells', text: 'Two\nlines', by: 'Ann' };
  expect(await cardOf(id, ann)).toMatchObject({ ...expected, isProposal: true, isOwn: true });
  expect(await cardOf(id, bob)).toMatchObject({ ...expected, isOwn: false });
});

test.each([
  ['a title that is too short', { title: ' ab ', text: '' }],
  ['a title that is too long', { title: 'a'.repeat(61), text: '' }],
  ['a text that is too long', { title: 'More wells', text: 'a'.repeat(501) }],
  ['no title', {}],
])('refuses a proposal with %s', async (_, body) => {
  expect((await post('', body, ann)).status).toBe(400);
});

test('limits how much one account can suggest', async () => {
  for (let i = 0; i < 10; i++) await propose(ann);
  expect((await post('', { title: 'More wells' }, ann)).status).toBe(429);
  await propose(bob);
});

test('an account has one reaction per card and can change it', async () => {
  const task = PLAN_TASKS[0]?.id ?? '';
  for (const card of [task, await propose(ann)]) {
    const react = async (reaction: string | null, session: Session) =>
      expect((await post('/react', { card, reaction }, session)).status).toBe(204);
    await react('like', ann);
    await react('like', bob);
    await react('love', bob);
    expect(await cardOf(card, bob)).toMatchObject({
      reactions: { like: 1, dislike: 0, love: 1 },
      reaction: 'love',
    });
    expect((await cardOf(card))?.reaction).toBeNull();
    await react(null, bob);
    expect(await cardOf(card, bob)).toMatchObject({
      reactions: { like: 1, dislike: 0, love: 0 },
      reaction: null,
    });
  }
});

test('refuses unknown reactions and cards', async () => {
  const card = await propose(ann);
  expect((await post('/react', { card, reaction: 'hate' }, ann)).status).toBe(400);
  for (const missing of ['p999999', 'p99999999999', 'nothing', 7, null])
    expect((await post('/react', { card: missing, reaction: 'like' }, ann)).status).toBe(404);
});

test('only an admin moves proposals, and nobody moves tasks', async () => {
  const card = await propose(ann);
  expect((await post('/move', { card, status: 'queued' }, ann)).status).toBe(403);
  expect((await post('/move', { card, status: 'queued' }, admin)).status).toBe(204);
  expect((await cardOf(card))?.status).toBe('queued');
  expect((await post('/move', { card, status: 'lost' }, admin)).status).toBe(400);
  const task = PLAN_TASKS[0]?.id;
  expect((await post('/move', { card: task, status: 'done' }, admin)).status).toBe(404);
});

test('authors delete their proposals until they are accepted, and admins any', async () => {
  const card = await propose(ann);
  await post('/react', { card, reaction: 'like' }, bob);
  expect((await post('/delete', { card }, bob)).status).toBe(404);
  await post('/move', { card, status: 'queued' }, admin);
  expect((await post('/delete', { card }, ann)).status).toBe(404);
  expect((await post('/delete', { card }, admin)).status).toBe(204);
  expect(await cardOf(card)).toBeUndefined();
  expect((await db.query('SELECT * FROM plan_reactions')).rows).toEqual([]);

  const other = await propose(ann);
  expect((await post('/delete', { card: other }, ann)).status).toBe(204);
});
