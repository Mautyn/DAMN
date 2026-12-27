import { expect, test } from '@playwright/test';
import { decodeServerMessage, encodeServerMessage } from '../packages/shared/src/protocol.js';
import type { ServerMessage } from '../packages/shared/src/protocol.js';
import { decodeClientMessage } from '../packages/shared/src/protocol.js';
import { WARES } from '../packages/shared/src/shop.js';
import { signInToPlay } from './account.js';
import { enter, walk, walkTo, watch } from './game.js';

for (const [width, height] of [
  [1280, 720],
  [640, 400],
] as const)
  test(`the market sells potions and dyes in ${width} × ${height}`, async ({ page }, info) => {
    // Earning enough takes hours, so this test plays the part of the server for purchases.
    let coins = 3000;
    let unlocks: string[] = [];
    let players: Extract<ServerMessage, { t: 'players' }>['players'] = [];
    await page.routeWebSocket('**/ws', (ws) => {
      const server = ws.connectToServer();
      const send = (message: ServerMessage) => ws.send(Buffer.from(encodeServerMessage(message)));
      server.onMessage((data) => {
        const message = decodeServerMessage(data as Buffer);
        if (message.t === 'coins') return send({ t: 'coins', coins });
        if (message.t === 'players') players = message.players;
        ws.send(data);
      });
      ws.onMessage((data) => {
        const message = decodeClientMessage(data as Buffer);
        if (message?.t === 'buy') {
          const ware = WARES[message.ware];
          if (!ware) throw new Error('Unknown ware');
          coins -= ware.price;
          unlocks = [...unlocks, ware.id];
          send({ t: 'coins', coins });
          return send({ t: 'unlocks', unlocks });
        }
        if (message?.t === 'wear') {
          const { dye } = message;
          return send({ t: 'players', players: players.map((player) => ({ ...player, dye })) });
        }
        server.send(data);
      });
    });
    await page.setViewportSize({ width, height });
    const seen = watch(page);
    await signInToPlay(page.context());
    await page.goto('/');
    await enter(page, seen, 'Hero');
    const seenText = (text: string) => () => page.getByText(text).isVisible();
    const fits = async (name: string) => {
      const window = page.getByRole('dialog', { name });
      const box = await window.boundingBox();
      expect(box?.y).toBeGreaterThanOrEqual(0);
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height);
      expect(await window.evaluate((node) => node.scrollHeight - node.clientHeight)).toBe(0);
      expect(await window.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);
    };

    // Along the open middle of the square to the upper stall on the right. On a slow page the
    // shortest step is longer than a tile, so no place here is narrower than two.
    await walkTo(page, seen, 'y', 21.7, 1.1);
    await walk(page, 'KeyD', seenText('G: Buy potions'));
    await page.keyboard.press('KeyG');
    const potions = page.getByRole('dialog', { name: 'Potions' });
    await expect(potions.getByRole('button', { name: 'Buy' })).toHaveCount(2);
    await fits('Potions');
    await page.screenshot({ path: info.outputPath('potions.png') });
    await page.keyboard.press('Escape');
    await expect(potions).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();

    // Down along the stalls to the lower one.
    await walkTo(page, seen, 'x', 28, 1);
    await walkTo(page, seen, 'y', 24.6, 1.4);
    await walk(page, 'KeyD', seenText('G: Buy dyes'));
    await page.keyboard.press('KeyG');
    const dyes = page.getByRole('dialog', { name: 'Dyes' });
    const amber = dyes.getByRole('region', { name: 'Amber' });
    await fits('Dyes');
    await expect(
      dyes.getByRole('region', { name: 'Curse' }).getByRole('button', { name: 'Too dear' }),
    ).toBeDisabled();
    await amber.getByRole('button', { name: 'Buy' }).click();
    await expect(dyes.getByText('2,000').first()).toBeVisible();
    await amber.getByRole('button', { name: 'Wear' }).click();
    await expect(amber.getByRole('button', { name: 'Worn' })).toBeDisabled();
    await page.screenshot({ path: info.outputPath('dyes.png') });
    await dyes.getByRole('button', { name: 'Done' }).click();
    await page.screenshot({ path: info.outputPath('worn.png') });
  });
