import { expect, test, type WebSocketRoute } from '@playwright/test';
import { partsOf } from '../packages/shared/src/item.js';
import {
  decodeServerMessage,
  encodeServerMessage,
  type ServerMessage,
  type Snapshot,
} from '../packages/shared/src/protocol.js';
import { signInToPlay } from './account.js';
import { enter, watch } from './game.js';

test('a player sees which bonuses of a set work, and the wave', async ({ page }, info) => {
  // The parts take many fights to collect, so this test hands them out in place of the server.
  let socket: WebSocketRoute | undefined;
  let last: Snapshot | undefined;
  await page.routeWebSocket('**/ws', (ws) => {
    socket = ws;
    ws.connectToServer().onMessage((data) => {
      const message = decodeServerMessage(data as Buffer);
      if (message.t === 'snapshot') last = message;
      ws.send(data);
    });
  });
  const send = (message: ServerMessage) => socket?.send(Buffer.from(encodeServerMessage(message)));
  const wear = (count: number) =>
    send({
      t: 'inventory',
      items: partsOf('crown', 'welldigger').map(({ id }, i) => ({
        position: i < count ? i : i + 4,
        item: id,
      })),
    });

  // The smallest screen, where the longest description still has to fit.
  await page.setViewportSize({ width: 640, height: 400 });
  const seen = watch(page);
  await signInToPlay(page.context());
  await page.goto('/');
  await enter(page, seen, 'Hero');

  const item = page.getByRole('article');
  const first = item.getByText('2 parts: +20% health');
  const second = item.getByText('4 parts: +20% damage, your class item pushes monsters back');
  wear(4);
  await page.getByRole('button', { name: 'Drowned King’s Lantern' }).hover();
  await expect(item.getByRole('heading', { name: 'Drowned Crown 4/4' })).toBeVisible();
  await expect(first).toHaveClass('better');
  await expect(second).toHaveClass('better');
  await page.screenshot({ path: info.outputPath('set.png') });
  const box = await item.boundingBox();
  expect(box?.y).toBeGreaterThanOrEqual(0);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(400);

  wear(3);
  await expect(item.getByRole('heading', { name: 'Drowned Crown 3/4' })).toBeVisible();
  await expect(first).toHaveClass('better');
  await expect(second).toHaveClass('muted');

  await page.setViewportSize({ width: 1280, height: 720 });
  const { x = 0, y = 0 } = last ?? {};
  send({ t: 'wave', x, y });
  await page.waitForTimeout(150);
  await page.screenshot({ path: info.outputPath('wave.png') });
});
