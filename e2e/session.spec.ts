import { expect, test, type Page } from '@playwright/test';
import { decodeServerMessage } from '../packages/shared/src/protocol.js';
import { signInToPlay } from './account.js';

/** Clicks Play and tracks what the server tells this page. */
async function play(page: Page) {
  const seen = { entered: [] as number[], x: NaN };
  page.on('websocket', (ws) =>
    ws.on('framereceived', ({ payload }) => {
      const message = decodeServerMessage(payload as Buffer);
      if (message.t === 'entered') seen.entered.push(message.self);
      if (message.t === 'snapshot') seen.x = message.x;
    }),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Play Hero' }).click();
  await expect.poll(() => seen.x).toBeGreaterThan(0);
  return seen;
}

test('a silent connection is replaced and the game continues in the same place', async ({
  page,
}) => {
  /** Whether the network swallows everything, without closing the connection. */
  let silent = false;
  let connections = 0;
  let entered = 0;
  let y = NaN;
  await page.routeWebSocket('**/ws', (ws) => {
    const mine = ++connections;
    const broken = () => silent && mine === 1;
    const server = ws.connectToServer();
    ws.onMessage((message) => {
      if (!broken()) server.send(message);
    });
    server.onMessage((payload) => {
      if (broken()) return;
      const message = decodeServerMessage(payload as Buffer);
      if (message.t === 'entered') entered = message.self;
      if (message.t === 'snapshot') y = message.y;
      ws.send(payload);
    });
    // The server never learns that the first connection is gone.
    ws.onClose((code, reason) => {
      if (!broken()) void server.close({ code, reason });
    });
  });
  await signInToPlay(page.context());
  await page.goto('/');
  await page.getByRole('button', { name: 'Play Hero' }).click();
  await expect.poll(() => y).toBeGreaterThan(0);
  const start = y;
  const self = entered;
  // Down, because a lamp may stand in the way on the sides.
  await page.keyboard.down('KeyS');
  await expect.poll(() => y).toBeGreaterThan(start + 3);
  await page.keyboard.up('KeyS');

  silent = true;
  entered = 0;
  // Checked on every frame, because `expect` looks once per second and the text may be gone by then.
  await page.waitForFunction(
    () => document.querySelector('#status')?.textContent === 'Connecting to the server…',
    undefined,
    { timeout: 10_000 },
  );
  await expect.poll(() => entered).toBe(self);
  await expect.poll(() => y).toBeGreaterThan(start + 3);
  // Nothing covers the game any more.
  await expect(page.locator('#status')).toBeHidden();

  // And the character still obeys.
  const reached = y;
  await page.keyboard.down('KeyW');
  await expect.poll(() => y).toBeLessThan(reached - 1);
  await page.keyboard.up('KeyW');
});

test('playing in a second window ends the game in the first', async ({ page, context }) => {
  await signInToPlay(context);
  const first = await play(page);
  const other = await context.newPage();
  const second = await play(other);
  await expect(page.getByRole('status')).toHaveText(
    'You are playing in another window. Refresh the page to play here.',
  );
  expect(second.entered).toEqual(first.entered);

  // The first window does not fight back.
  await page.waitForTimeout(2000);
  expect(first.entered).toHaveLength(1);
  await expect(other.locator('#status')).toBeHidden();
});
