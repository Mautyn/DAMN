import { expect, test, type Page } from '@playwright/test';
import { decodeServerMessage, Kind, type EntityState } from '../packages/shared/src/protocol.js';
import { signInToPlay } from './account.js';

/** Logs in with a new account, clicks Play and tracks what the server tells this browser. */
async function play(page: Page) {
  const seen = { self: 0, players: [] as EntityState[], monsters: [] as EntityState[] };
  page.on('websocket', (ws) =>
    ws.on('framereceived', ({ payload }) => {
      const message = decodeServerMessage(payload as Buffer);
      if (message.t === 'entered') seen.self = message.self;
      if (message.t !== 'snapshot') return;
      seen.players = message.entities.filter(({ kind }) => kind === Kind.player);
      seen.monsters = message.entities.filter(({ kind }) => kind !== Kind.player);
    }),
  );
  await signInToPlay(page.context());
  await page.goto('/');
  await page.getByRole('button', { name: 'Play Hero' }).click();
  await expect.poll(() => seen.players.length).toBeGreaterThan(0);
  return seen;
}

test('two browsers see each other move', async ({ page: a, browser }) => {
  const seenByA = await play(a);
  const second = await browser.newContext();
  const b = await second.newPage();
  const seenByB = await play(b);
  await expect.poll(() => seenByA.players.length).toBe(2);
  await expect.poll(() => seenByB.players.length).toBe(2);

  /** How many tiles the other player is above this one. */
  const height = ({ self, players }: typeof seenByA) => {
    const me = players.find((e) => e.id === self);
    const other = players.find((e) => e.id !== self);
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

test('holding the mouse button shoots the monster it points at', async ({ page }) => {
  const seen = await play(page);
  const me = () => seen.players.find(({ id }) => id === seen.self) ?? { x: NaN, y: NaN };
  const nearest = () =>
    seen.monsters.filter(({ x }) => x > me().x).toSorted((a, b) => a.x - b.x)[0];

  await page.keyboard.down('KeyD');
  await expect.poll(() => (nearest()?.x ?? NaN) - me().x, { intervals: [20] }).toBeLessThan(3);
  await page.keyboard.up('KeyD');
  const target = nearest();
  if (!target) throw new Error('No monster nearby');

  // The player stands in the middle of the screen, where a tile is 48 pixels.
  const x = 640 + (target.x - me().x) * 48;
  const y = 360 + (target.y - me().y) * 48 - 24;
  await page.mouse.move(x, y);
  expect(target.health).toBe(1);
  const health = () => seen.monsters.find(({ id }) => id === target.id)?.health;
  await page.mouse.down();
  await expect.poll(health).toBeLessThan(1);
  // Dead monsters are gone.
  await expect.poll(health).toBeUndefined();
  await page.mouse.up();
});
