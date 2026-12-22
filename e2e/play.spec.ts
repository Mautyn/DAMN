import { expect, test, type Page } from '@playwright/test';
import { decodeServerMessage, type EntityState } from '../packages/shared/src/protocol.js';
import { signInToPlay } from './account.js';

/** Logs in with a new account, clicks Play and tracks what the server tells this browser. */
async function play(page: Page) {
  const seen = { self: 0, entities: [] as EntityState[] };
  page.on('websocket', (ws) =>
    ws.on('framereceived', ({ payload }) => {
      const message = decodeServerMessage(payload as Buffer);
      if (message.t === 'entered') seen.self = message.self;
      if (message.t === 'snapshot') seen.entities = message.entities;
    }),
  );
  await signInToPlay(page.context());
  await page.goto('/');
  await page.getByRole('button', { name: 'Play Hero' }).click();
  await expect.poll(() => seen.entities.length).toBeGreaterThan(0);
  return seen;
}

test('two browsers see each other move', async ({ page: a, browser }) => {
  const seenByA = await play(a);
  const second = await browser.newContext();
  const b = await second.newPage();
  const seenByB = await play(b);
  await expect.poll(() => seenByA.entities.length).toBe(2);
  await expect.poll(() => seenByB.entities.length).toBe(2);

  /** How many tiles the other player is above this one. */
  const height = ({ self, entities }: typeof seenByA) => {
    const me = entities.find((e) => e.id === self);
    const other = entities.find((e) => e.id !== self);
    return me && other ? me.y - other.y : NaN;
  };
  // Players start within 2 tiles of each other, so the top of the screen shows only grass.
  const topOfScreen = (page: Page) =>
    page.screenshot({ clip: { x: 0, y: 0, width: 1280, height: 190 } });

  for (const [walker, watcher, seen] of [
    [a, b, seenByB],
    [b, a, seenByA],
  ] as const) {
    const before = await topOfScreen(watcher);
    await walker.bringToFront();
    await walker.keyboard.down('KeyW');
    await expect.poll(() => height(seen), { intervals: [20] }).toBeGreaterThan(4.5);
    await walker.keyboard.up('KeyW');
    expect((await topOfScreen(watcher)).equals(before)).toBe(false);

    // Level again, so the other player can take a turn.
    await walker.keyboard.down('KeyS');
    await expect.poll(() => height(seen), { intervals: [20] }).toBeLessThan(1);
    await walker.keyboard.up('KeyS');
    await expect.poll(async () => (await topOfScreen(watcher)).equals(before)).toBe(true);
  }

  await second.close();
});
