import { expect, test, type WebSocketRoute } from '@playwright/test';
import { Location } from '../packages/shared/src/location.js';
import {
  decodeServerMessage,
  encodeServerMessage,
  type Snapshot,
} from '../packages/shared/src/protocol.js';
import type { PortalState } from '../packages/shared/src/travel.js';
import { signInToPlay } from './account.js';
import { enter, watch } from './game.js';

// Its players enter a dungeon. See playwright.config.ts.
test.use({ baseURL: 'http://localhost:3104' });

test('a player sees a dungeon and the portals in it', async ({ page }, info) => {
  // Killing the boss takes long, so this test opens portals in place of the server.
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
  const open = (changes: Partial<PortalState>) => {
    const { x = 0, y = 0 } = last ?? {};
    const portal = { id: 1, x: x + 1, y, to: Location.outlands, isFull: false, ...changes };
    socket?.send(Buffer.from(encodeServerMessage({ t: 'portals', portals: [portal] })));
  };

  const seen = watch(page);
  await signInToPlay(page.context());
  await page.goto('/');
  await enter(page, seen, 'Hero');
  expect(seen.location).toBe(Location.crypt);
  await expect(page.locator('#travel p')).toBeHidden();

  // Only the first room and the corridors that leave it are on the minimap.
  const dark = await page.locator('canvas.minimap').evaluate((canvas: HTMLCanvasElement) => {
    const { width, height } = canvas;
    const pixels = canvas.getContext('2d')?.getImageData(0, 0, width, height).data ?? [];
    // The red of the outline, #08070c.
    return pixels.filter((value, i) => i % 4 === 0 && value === 8).length / (width * height);
  });
  expect(dark).toBeGreaterThan(0.7);
  expect(dark).toBeLessThan(1);

  open({});
  await expect(page.getByText('G: Outlands')).toBeVisible();
  await page.screenshot({ path: info.outputPath('dungeon.png') });
  open({ to: Location.crypt, isFull: true });
  await expect(page.getByText('Sunken Crypt is full')).toBeVisible();
  open({ x: (last?.x ?? 0) + 3 });
  await expect(page.locator('#travel p')).toBeHidden();
});
