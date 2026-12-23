import { expect, test, type Page } from '@playwright/test';
import { PNG } from 'pngjs';
import { Location } from '../packages/shared/src/location.js';
import { signInToPlay } from './account.js';
import { enter, walkTo, watch } from './game.js';

/** The server whose players enter the Outlands. */
test.use({ baseURL: 'http://localhost:3102' });

/** Logs in with a new account and starts the game. */
async function play(page: Page) {
  const seen = watch(page);
  await signInToPlay(page.context());
  await page.goto('/');
  await enter(page, seen, 'Hero');
  return seen;
}

test('two browsers see each other move', async ({ page: a, browser }) => {
  const seenByA = await play(a);
  const second = await browser.newContext();
  const b = await second.newPage();
  const seenByB = await play(b);
  await expect.poll(() => seenByA.players.length).toBe(2);
  await expect.poll(() => seenByB.players.length).toBe(2);

  const yOf = ({ self, players }: typeof seenByA) => players.find((e) => e.id === self)?.y ?? NaN;
  // Players start within 2 tiles of each other, so the top of the screen shows only grass.
  // Cut out here, because with `clip` the browser in CI leaves the canvas out of the picture.
  const topOfScreen = async (page: Page) => {
    const { data, width } = PNG.sync.read(await page.screenshot());
    return data.subarray(0, width * 190 * 4);
  };

  for (const [walker, seenByWalker, watcher, seenByWatcher] of [
    [a, seenByA, b, seenByB],
    [b, seenByB, a, seenByA],
  ] as const) {
    // The picture of whoever has just walked may still be coming to rest.
    let before = await topOfScreen(watcher);
    await expect
      .poll(async () => {
        const previous = before;
        before = await topOfScreen(watcher);
        return before.equals(previous);
      })
      .toBe(true);
    await walker.bringToFront();
    // Far enough to stand in the top of the picture, but not beyond it. On a slow page the shortest
    // step is longer than a tile, so nothing here needs a more exact place.
    await walkTo(walker, seenByWalker, 'y', yOf(seenByWatcher) - 5, 1.2);
    await expect.poll(async () => (await topOfScreen(watcher)).equals(before)).toBe(false);

    // Level again, so the other player can take a turn.
    await walkTo(walker, seenByWalker, 'y', yOf(seenByWatcher), 1.2);
    await expect.poll(async () => (await topOfScreen(watcher)).equals(before)).toBe(true);
  }

  await second.close();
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
