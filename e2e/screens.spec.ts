import { expect, test, type Locator, type Page, type WebSocketRoute } from '@playwright/test';
import { PNG } from 'pngjs';
import { CLASSES } from '../packages/shared/src/character.js';
import {
  decodeServerMessage,
  encodeServerMessage,
  Kind,
  type Snapshot,
} from '../packages/shared/src/protocol.js';
import { RANKING_SIZE, type Ranking } from '../packages/shared/src/ranking.js';
import { signIn } from './account.js';
import { enter, watch } from './game.js';

const FULL_BOARD: Ranking = {
  top: Array.from({ length: RANKING_SIZE }, (_, i) => ({
    rank: i + 1,
    id: -i,
    name: 'WWWWWWWWWWWWWWWW'.slice(i % 8),
    class: CLASSES[i % CLASSES.length]?.id ?? 'mage',
    level: 50 - i,
    points: 1_234_567 / (i + 1),
  })),
  own: [],
};

/** Nothing sticks out of the page, and nothing inside has to be scrolled to. */
async function expectToFit(page: Page, part: Locator) {
  await expect(part).toBeVisible();
  const box = await part.boundingBox();
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect(box?.y).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height);
  const hidden = await part.evaluate((e) => [
    e.scrollWidth - e.clientWidth,
    e.scrollHeight - e.clientHeight,
  ]);
  expect(Math.max(...hidden)).toBeLessThanOrEqual(0);
}

for (const [width, height] of [
  [2560, 1440],
  [1920, 1080],
  [1280, 720],
  [640, 400],
] as const)
  test(`every screen fits in ${width} × ${height}`, async ({ page, context }, info) => {
    // Without a graphics card the biggest page is slow to draw: over 5 minutes on some CI machines.
    test.setTimeout(480_000);
    await page.setViewportSize({ width, height });
    const shoot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
    const dialog = (name: string) => page.getByRole('dialog', { name });

    // A full board with the longest names, which takes months to collect.
    await page.route('**/api/ranking', (route) => route.fulfill({ json: FULL_BOARD }));
    const seen = watch(page);
    await page.goto('/');
    await expectToFit(page, page.locator('#login'));
    await shoot('login');

    await signIn(context);
    for (const [slot, classId, name] of [
      [1, 'archer', 'Borys'],
      [2, 'mage', 'Sixteen_Letters_'],
    ] as const) {
      const data = { slot, class: classId, name };
      expect((await context.request.post('/api/characters', { data })).status()).toBe(201);
    }
    await page.reload();
    const menu = page.locator('#menu');
    const play = page.getByRole('button', { name: 'Play Borys' });
    await expect(play).toBeVisible();
    await expectToFit(page, menu);
    await expectToFit(page, page.locator('.sheet'));
    // The status line covers none of the buttons.
    const logout = await page.getByRole('button', { name: 'Log out' }).boundingBox();
    const status = await page.getByRole('status').boundingBox();
    expect(status?.y).toBeGreaterThanOrEqual((logout?.y ?? NaN) + (logout?.height ?? NaN));
    await shoot('select');

    await page.getByRole('button', { name: 'Ranking' }).click();
    await expect(dialog('Ranking').getByRole('row')).toHaveCount(RANKING_SIZE + 1);
    // Only down, to see the rest of the board.
    const board = dialog('Ranking').locator('.board');
    expect(await board.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
    await expectToFit(page, dialog('Ranking'));
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Account' }).click();
    await expect(dialog('Account').getByText('(not confirmed)')).toBeVisible();
    await expectToFit(page, dialog('Account'));
    await shoot('account');
    await page.getByRole('button', { name: 'Change password' }).click();
    await expectToFit(page, dialog('Account'));
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByRole('button', { name: 'Create a character in slot 3' }).click();
    // Keys that open windows in the game only write here.
    await page.getByLabel('Name', { exact: true }).pressSequentially('bip');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    for (const name of ['Welldigger', 'Mage', 'Shade']) {
      await page.locator('label', { hasText: name }).click();
      await expect(page.getByRole('heading', { name })).toBeVisible();
      await expectToFit(page, menu);
    }
    await shoot('create');
    await page.getByRole('button', { name: 'Back' }).click();

    await enter(page, seen, 'Borys');
    await expect(page.getByRole('status')).toBeHidden();
    await expectToFit(page, page.getByRole('complementary'));
    await expect(page.getByText('Wellrim')).toBeVisible();
    await shoot('hud');

    const character = page.getByRole('region', { name: 'Character' });
    await page.keyboard.press('KeyI');
    await expect(character.getByRole('heading', { name: 'Borys' })).toBeVisible();
    await page.getByRole('button', { name: 'Worn Bow' }).click();
    await expectToFit(page, character);
    await expectToFit(page, page.getByRole('article'));
    await shoot('character');
    // Closes only this window.
    await page.keyboard.press('Escape');
    await expect(character).toBeHidden();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    for (const name of ['Party', 'Ranking', 'Settings']) {
      await page.getByRole('button', { name, exact: true }).click();
      await expectToFit(page, dialog(name));
      await shoot(name.toLowerCase());
      await page.keyboard.press('Escape');
      await expect(dialog(name)).toBeHidden();
    }
  });

test.describe('in the Outlands', () => {
  test.use({ baseURL: 'http://localhost:3102' });

  test('the panel names the zone and shows a boss in its place', async ({
    page,
    context,
  }, info) => {
    // Getting to a boss takes long, so this test puts one next to the player.
    let isBossNear = false;
    let kind: Kind = Kind['well-bies'];
    await page.routeWebSocket('**/ws', (ws: WebSocketRoute) => {
      ws.connectToServer().onMessage((data) => {
        const message = decodeServerMessage(data as Buffer);
        if (message.t !== 'snapshot' || !isBossNear) return ws.send(data);
        const { x, y } = message;
        const boss = { id: 9999, kind, x: x + 4, y, health: 0.55 };
        const snapshot: Snapshot = { ...message, entities: [...message.entities, boss] };
        ws.send(Buffer.from(encodeServerMessage(snapshot)));
      });
    });
    // The lowest page in art pixels, apart from the very smallest one.
    await page.setViewportSize({ width: 2560, height: 1440 });
    const seen = watch(page);
    await signIn(context);
    const data = { slot: 1, class: 'mage', name: 'Hero' };
    expect((await context.request.post('/api/characters', { data })).status()).toBe(201);
    await page.goto('/');
    await enter(page, seen, 'Hero');

    const panel = page.getByRole('complementary');
    const zone = panel.getByText('Meadows');
    await expect(zone).toBeVisible();
    await expect(panel.locator('.place')).toHaveText('MeadowsLv 1');
    isBossNear = true;
    const health = panel.getByRole('progressbar', { name: 'Health of Bies of the Well' });
    await expect(health).toHaveText('Bies of the Well');
    await expect(zone).toBeHidden();
    await expectToFit(page, panel);
    await page.screenshot({ path: info.outputPath('boss.png') });
    // The longest names take two lines and move what is below them.
    const level = panel.getByText('Lv 1', { exact: true }).last();
    for (const [longest, name] of [
      [Kind['dream-mother'], 'Mother of Nightmares'],
      [Kind['deathless-king'], 'Koshchei the Undying'],
    ] as const) {
      kind = longest;
      const bar = panel.getByRole('progressbar', { name: `Health of ${name}` });
      await expect(bar).toHaveText(name);
      await expectToFit(page, panel);
      const box = await bar.locator('span').boundingBox();
      const end = (box?.y ?? NaN) + (box?.height ?? NaN);
      // The pixel around the text of the bar.
      expect((await level.boundingBox())?.y).toBeGreaterThanOrEqual(end - 7);
      await page.screenshot({ path: info.outputPath(`${longest}.png`) });
    }
    isBossNear = false;
    await expect(health).toBeHidden();
    await expect(zone).toBeVisible();
  });

  test('no dark lines cross the ground in 1366 × 768', async ({ page, context }) => {
    // Among the common sizes only this one had them, see the borders in packages/art/src/build.ts.
    await page.setViewportSize({ width: 1366, height: 768 });
    const seen = watch(page);
    await signIn(context);
    const data = { slot: 1, class: 'mage', name: 'Hero' };
    expect((await context.request.post('/api/characters', { data })).status()).toBe(201);
    await page.goto('/');
    await enter(page, seen, 'Hero');
    const { width, height, data: pixels } = PNG.sync.read(await page.screenshot());
    const isDark = (x: number, y: number) => {
      const at = (y * width + x) * 4;
      return pixels.subarray(at, at + 3).every((value) => value < 16);
    };
    // Left of the panel.
    const columns = Array.from({ length: 1000 }, (_, x) => x);
    const lines = Array.from({ length: height }, (_, y) => y).filter(
      (y) => columns.filter((x) => isDark(x, y)).length > 800,
    );
    expect(lines).toEqual([]);
  });
});
