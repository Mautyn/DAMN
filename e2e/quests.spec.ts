import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import { Location } from '../packages/shared/src/location.js';
import {
  decodeClientMessage,
  decodeServerMessage,
  encodeServerMessage,
} from '../packages/shared/src/protocol.js';
import { questOf } from '../packages/shared/src/quest.js';
import { signInToPlay } from './account.js';
import { enter, watch } from './game.js';

/** Holds a key until the condition holds. */
async function walk(page: Page, key: string, until: () => Promise<boolean> | boolean) {
  await page.keyboard.down(key);
  await expect.poll(until, { intervals: [20] }).toBe(true);
  await page.keyboard.up(key);
}

for (const [width, height] of [
  [1280, 720],
  [640, 400],
] as const)
  test(`the reeve shows the daily missions in ${width} × ${height}`, async ({ page }, info) => {
    // Finishing a mission takes long, so this test only tells the page that the first one is done.
    let isDone = false;
    let claimed: number | null = null;
    await page.routeWebSocket('**/ws', (ws: WebSocketRoute) => {
      const server = ws.connectToServer();
      ws.onMessage((data) => {
        const message = decodeClientMessage(data as Buffer);
        if (message?.t === 'claimQuest') claimed = message.quest;
        server.send(data);
      });
      server.onMessage((data) => {
        ws.send(data);
        const message = decodeServerMessage(data as Buffer);
        if (message.t === 'quests') quests = message.quests;
        if (message.t !== 'snapshot' || !isDone) return;
        isDone = false;
        const [first, ...others] = quests;
        if (!first) return;
        const count = questOf(first.id)?.amount ?? 0;
        const done = { t: 'quests', quests: [{ ...first, count }, ...others] } as const;
        ws.send(Buffer.from(encodeServerMessage(done)));
      });
    });
    let quests: readonly { id: string; count: number; claimed: boolean }[] = [];
    await page.setViewportSize({ width, height });
    const seen = watch(page);
    await signInToPlay(page.context());
    await page.goto('/');
    await enter(page, seen, 'Hero');
    const me = () => seen.players.find(({ id }) => id === seen.self);
    const seenText = (text: string) => () => page.getByText(text).isVisible();

    // Between the well and the lamps, above the stalls and past the vault. Its side then leads up to
    // the door, wherever exactly the player has stopped.
    await walk(page, 'KeyW', () => (me()?.y ?? Infinity) < 17.8);
    await walk(page, 'KeyA', () => (me()?.x ?? Infinity) < 14.2);
    await page.keyboard.down('KeyD');
    await walk(page, 'KeyW', () => (me()?.y ?? Infinity) < 16);
    await page.keyboard.up('KeyD');
    await walk(page, 'KeyW', seenText('G: Moot Hall'));
    await page.screenshot({ path: info.outputPath('outside.png') });
    await page.keyboard.press('KeyG');
    await expect.poll(() => seen.location).toBe(Location.mootHall);

    await walk(page, 'KeyW', seenText('G: Daily missions'));
    await page.screenshot({ path: info.outputPath('hall.png') });
    await page.keyboard.press('KeyG');
    const board = page.getByRole('dialog', { name: 'Daily missions' });
    await expect(board.getByRole('button', { name: 'Collect' })).toHaveCount(3);
    for (const button of await board.getByRole('button', { name: 'Collect' }).all())
      await expect(button).toBeDisabled();
    const box = await board.boundingBox();
    expect(box?.y).toBeGreaterThanOrEqual(0);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height);
    expect(await board.evaluate((node) => node.scrollHeight - node.clientHeight)).toBe(0);

    isDone = true;
    const collect = board.getByRole('button', { name: 'Collect' }).first();
    await expect(collect).toBeEnabled();
    await page.screenshot({ path: info.outputPath('missions.png') });
    await collect.click();
    await expect.poll(() => claimed).toBe(0);
    await page.keyboard.press('Escape');
    await expect(board).toBeHidden();
    await expect(page.getByText('Mission done:')).toBeVisible();

    // The door leads back to town.
    await walk(page, 'KeyS', () => (me()?.y ?? 0) > 6);
    await walk(page, 'KeyA', seenText('G: Wellrim'));
    await page.keyboard.press('KeyG');
    await expect.poll(() => seen.location).toBe(Location.town);
  });
