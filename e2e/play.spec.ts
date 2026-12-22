import { expect, test, type Page } from '@playwright/test';
import { Location } from '../packages/shared/src/location.js';
import {
  decodeClientMessage,
  decodeServerMessage,
  Kind,
  type EntityState,
} from '../packages/shared/src/protocol.js';
import { signInToPlay } from './account.js';

/** The server whose players enter the Outlands. */
test.use({ baseURL: 'http://localhost:3102' });

/** Logs in with a new account, clicks Play and tracks what the server tells this browser. */
async function play(page: Page) {
  const seen = {
    self: 0,
    players: [] as EntityState[],
    monsters: [] as EntityState[],
    location: NaN,
    /** Shots this browser asked for. */
    shots: 0,
    /** Projectiles of monsters. */
    threats: 0,
    xp: 0,
  };
  page.on('websocket', (ws) => {
    ws.on('framesent', ({ payload }) => {
      if (decodeClientMessage(payload as Buffer)?.t === 'shoot') seen.shots++;
    });
    ws.on('framereceived', ({ payload }) => {
      const message = decodeServerMessage(payload as Buffer);
      if (message.t === 'entered') {
        seen.self = message.self;
        seen.location = message.location;
      }
      if (message.t === 'fired' && message.shot.hostile) seen.threats++;
      if (message.t !== 'snapshot') return;
      seen.xp = message.xp;
      seen.players = message.entities.filter(({ kind }) => kind === Kind.player);
      seen.monsters = message.entities.filter(({ kind }) => kind !== Kind.player);
    });
  });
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

test('a monster chases the player, attacks and gives experience when killed', async ({ page }) => {
  const seen = await play(page);
  const me = () => seen.players.find(({ id }) => id === seen.self) ?? { x: NaN, y: NaN };
  const distance = ({ x, y }: EntityState) => Math.hypot(x - me().x, y - me().y);
  const nearest = () => seen.monsters.toSorted((a, b) => distance(a) - distance(b))[0];

  // Towards the monsters in the corner, until one of them comes close.
  await page.keyboard.down('KeyD');
  await page.keyboard.down('KeyS');
  await expect.poll(() => distance(nearest() as EntityState), { intervals: [20] }).toBeLessThan(7);
  await page.keyboard.up('KeyD');
  await page.keyboard.up('KeyS');
  await expect.poll(() => seen.threats).toBeGreaterThan(0);

  const id = nearest()?.id;
  const target = () => seen.monsters.find((monster) => monster.id === id);
  await page.mouse.down();
  // Dead monsters are gone.
  await expect
    .poll(
      async () => {
        const monster = target();
        if (!monster) return true;
        // The player stands in the middle of the screen, where a tile is 48 pixels.
        const x = 640 + (monster.x - me().x) * 48;
        const y = 360 + (monster.y - me().y) * 48 - 24;
        await page.mouse.move(x, y);
        return false;
      },
      { intervals: [50], timeout: 15_000 },
    )
    .toBe(true);
  await page.mouse.up();
  expect(seen.shots).toBeGreaterThan(0);
  await expect.poll(() => seen.xp).toBeGreaterThan(0);
  await expect(page.getByText('Lv 1', { exact: true })).toBeVisible();
  const experience = page.getByRole('progressbar', { name: 'Experience' });
  await expect(experience).toHaveAttribute('aria-valuenow', String(seen.xp));
  await expect(page.getByRole('progressbar', { name: 'Health' })).toHaveText(/^\d+\/170$/);
});

test.describe('in town', () => {
  test.use({ baseURL: 'http://localhost:3100' });

  test('players see each other and cannot shoot', async ({ page: a, browser }, info) => {
    const seenByA = await play(a);
    const second = await browser.newContext();
    const b = await second.newPage();
    const seenByB = await play(b);
    for (const { location } of [seenByA, seenByB]) expect(location).toBe(Location.town);
    await expect.poll(() => seenByA.players.length).toBe(2);
    await expect.poll(() => seenByB.players.length).toBe(2);
    expect(seenByA.monsters).toEqual([]);

    await b.mouse.move(640, 600);
    await b.mouse.down();
    await b.keyboard.down('KeyS');
    const height = () => seenByA.players.find(({ id }) => id === seenByB.self)?.y;
    const start = height() ?? NaN;
    await expect.poll(height).toBeGreaterThan(start + 2);
    await b.keyboard.up('KeyS');
    await b.mouse.up();
    expect(seenByB.shots).toBe(0);
    await a.screenshot({ path: info.outputPath('town.png') });
    await second.close();
  });
});
