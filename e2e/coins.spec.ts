import { expect, test } from '@playwright/test';
import { Location } from '../packages/shared/src/location.js';
import { decodeServerMessage, encodeServerMessage } from '../packages/shared/src/protocol.js';
import { signInToPlay } from './account.js';
import { enter, watch } from './game.js';

for (const [width, height] of [
  [1280, 720],
  [640, 400],
] as const)
  test(`town shows the coins in the corner in ${width} × ${height}`, async ({ page }, info) => {
    // Nothing gives any yet, so this test plays the part of the server for them.
    await page.routeWebSocket('**/ws', (ws) => {
      const server = ws.connectToServer();
      server.onMessage((data) => {
        const isCoins = decodeServerMessage(data as Buffer).t === 'coins';
        ws.send(
          isCoins ? Buffer.from(encodeServerMessage({ t: 'coins', coins: 1_234_567 })) : data,
        );
      });
    });
    await page.setViewportSize({ width, height });
    const seen = watch(page);
    await signInToPlay(page.context());
    await page.goto('/');
    await enter(page, seen, 'Hero');

    const coins = page.getByTitle('Groats');
    await expect(coins).toHaveText('1,234,567');
    await page.screenshot({ path: info.outputPath('coins.png') });
    // Right beside the panel, at the top.
    const box = await coins.boundingBox();
    const panel = await page.locator('.side-panel').boundingBox();
    const right = (box?.x ?? 0) + (box?.width ?? 0);
    expect(right).toBeLessThanOrEqual(panel?.x ?? 0);
    expect(right).toBeGreaterThan((panel?.x ?? 0) - 20);
    expect(box?.y).toBeLessThan(20);

    // Out of the way where monsters are.
    const isUp = page.getByText('G: Outlands');
    await page.keyboard.down('KeyW');
    await expect(isUp).toBeVisible();
    await page.keyboard.up('KeyW');
    await page.keyboard.press('KeyG');
    await expect.poll(() => seen.location).toBe(Location.outlands);
    await expect(coins).toBeHidden();
  });
