import { expect, test } from '@playwright/test';
import {
  decodeClientMessage,
  decodeServerMessage,
  encodeServerMessage,
  Kind,
  type Snapshot,
} from '../packages/shared/src/protocol.js';
import { signInToPlay } from './account.js';
import { enter, watch } from './game.js';

/** The server whose players enter the Outlands. */
test.use({ baseURL: 'http://localhost:3102' });

for (const [width, height] of [
  [1280, 720],
  [640, 400],
] as const)
  test(`only a first character gets hints in ${width} × ${height}`, async ({ page }, info) => {
    // Monsters come and hurt when they like, so this test decides about them in place of the server.
    let change: (snapshot: Snapshot) => Partial<Snapshot> = ({ entities }) => ({
      entities: entities.filter(({ kind }) => kind === Kind.player),
    });
    let drunk = 0;
    await page.routeWebSocket('**/ws', (ws) => {
      const server = ws.connectToServer();
      server.onMessage((data) => {
        const message = decodeServerMessage(data as Buffer);
        if (message.t !== 'snapshot') return ws.send(data);
        const healthPotions = message.healthPotions - drunk;
        const changed = { ...message, healthPotions, ...change(message) };
        ws.send(Buffer.from(encodeServerMessage(changed)));
      });
      ws.onMessage((data) => {
        if (decodeClientMessage(data as Buffer)?.t === 'drink') drunk = 1;
        else server.send(data);
      });
    });
    await page.setViewportSize({ width, height });
    const seen = watch(page);
    await signInToPlay(page.context());
    await page.goto('/');
    await enter(page, seen, 'Hero');
    const hint = page.locator('.hint');

    await expect(hint).toHaveText('Hold the left mouse button to attack');
    // At the top, where it does not cover the fight, and not much wider than its text.
    const first = await hint.boundingBox();
    expect((first?.y ?? NaN) + (first?.height ?? NaN)).toBeLessThan(height / 4);
    expect(first?.width).toBeLessThan(width * 0.6);
    await page.screenshot({ path: info.outputPath('shoot.png') });
    await page.mouse.move(width / 4, height / 3);
    await page.mouse.down();
    await expect(hint).toBeHidden();
    await page.mouse.up();

    const drowner = { id: 4_000_000_000, kind: Kind.drowner, health: 1 };
    change = ({ entities }) => {
      const [{ x, y } = { x: 0, y: 0 }] = entities;
      return { entities: [...entities, { ...drowner, x: x - 3, y: y - 2 }] };
    };
    await expect(hint).toContainText('Press Space to use your class item.');
    const box = await hint.boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height);
    await page.screenshot({ path: info.outputPath('item.png') });
    await page.keyboard.press('Space', { delay: 200 });
    await expect(hint).toBeHidden();

    change = ({ maxHp }) => ({ hp: maxHp / 2 });
    await expect(hint).toHaveText('Press F to drink a health potion, or V for mana');
    await page.screenshot({ path: info.outputPath('potion.png') });
    await page.keyboard.press('KeyF');
    await expect(hint).toBeHidden();

    // They stay away after a refresh, and the next character gets none.
    await page.context().request.post('/api/characters', {
      data: { slot: 2, class: 'mage', name: 'Second' },
    });
    for (const name of ['Hero', 'Second']) {
      await page.reload();
      await enter(page, seen, name);
      // Long enough for many snapshots.
      await page.waitForTimeout(1000);
      await expect(hint).toBeHidden();
    }
  });
