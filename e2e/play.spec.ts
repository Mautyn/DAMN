import { expect, test, type Page } from '@playwright/test';
import { PNG } from 'pngjs';
import { Location } from '../packages/shared/src/location.js';
import { signInToPlay } from './account.js';
import { enter, walk, walkTo, watch } from './game.js';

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
  // Hints come and go in the part of the picture that is compared below.
  for (const page of [a, b]) await page.locator('.hint').evaluate((hint) => hint.remove());

  const yOf = ({ self, players }: typeof seenByA) => players.find((e) => e.id === self)?.y ?? NaN;
  // Players within 3 tiles of each other are not there, so the top of the screen shows only grass.
  // Cut out here, because with `clip` the browser in CI leaves the canvas out of the picture.
  const topOfScreen = async (page: Page) => {
    const { data, width } = PNG.sync.read(await page.screenshot());
    // Without the panel, whose minimap shows the other player too.
    const row = (y: number) => data.subarray(y * width * 4, (y * width + 1016) * 4);
    return Buffer.concat(Array.from({ length: 120 }, (_, y) => row(y)));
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
    // step is up to three tiles long, so nothing here needs a more exact place.
    await walkTo(walker, seenByWalker, 'y', yOf(seenByWatcher) - 5.5, 1.7);
    await expect.poll(async () => (await topOfScreen(watcher)).equals(before)).toBe(false);

    // Close again, so the other player can take a turn.
    await walkTo(walker, seenByWalker, 'y', yOf(seenByWatcher) + 1, 2);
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

test('the map zooms out and teleports to another player', async ({ page: a, browser }, info) => {
  // Two games drawn at once without a graphics card.
  test.slow();
  const seenByA = await play(a);
  const second = await browser.newContext();
  const b = await second.newPage();
  const seenByB = await play(b);
  const self = ({ self: id, players }: typeof seenByA) => players.find((e) => e.id === id);
  const start = self(seenByB)?.x ?? NaN;
  await walk(b, 'KeyA', () => (self(seenByB)?.x ?? NaN) < start - 9);
  // Somewhere on the way back it would still be walking.
  await walkTo(b, seenByB, 'x', start - 10, 3);
  const apart = () => Math.abs((self(seenByA)?.x ?? NaN) - (self(seenByB)?.x ?? NaN));
  expect(apart()).toBeGreaterThan(4);

  await a.bringToFront();
  const minimap = a.getByRole('button', { name: 'Map', exact: true });
  const near = await minimap.screenshot();
  await minimap.hover();
  await a.mouse.wheel(0, 100);
  await a.mouse.wheel(0, 100);
  await expect.poll(async () => (await minimap.screenshot()).equals(near)).toBe(false);
  await a.screenshot({ path: info.outputPath('minimap.png') });

  await a.keyboard.press('KeyM');
  const map = a.getByRole('dialog', { name: 'Map' });
  await expect(map).toBeVisible();
  await expect(map.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
  const target = map.getByRole('button', { name: 'Teleport to Hero' });
  await expect(target).toBeEnabled();
  await a.screenshot({ path: info.outputPath('map.png') });
  await map.getByRole('button', { name: 'Zoom in' }).click();
  await map.getByRole('button', { name: 'Zoom in' }).click();
  await a.screenshot({ path: info.outputPath('zoomed.png') });
  await target.click();
  await expect(map).toBeHidden();
  await expect(a.getByRole('progressbar', { name: 'Teleport to a player' })).toBeVisible();
  await expect.poll(apart).toBeLessThan(0.1);
  await a.screenshot({ path: info.outputPath('arrived.png') });

  await a.keyboard.press('KeyM');
  await expect(map.getByText(/Ready in \d+ s/)).toBeVisible();
  await expect(target).toBeDisabled();
  await a.setViewportSize({ width: 640, height: 400 });
  await a.screenshot({ path: info.outputPath('small.png') });
  expect(await map.evaluate((e) => e.scrollHeight <= e.clientHeight)).toBe(true);
  expect(await map.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await a.keyboard.press('Escape');
  await expect(a.getByRole('dialog')).toHaveCount(0);
  await second.close();
});
