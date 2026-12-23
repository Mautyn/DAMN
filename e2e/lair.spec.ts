import { expect, test, type WebSocketRoute } from '@playwright/test';
import { Tile } from '../packages/shared/src/map.js';
import { decodeServerMessage, encodeServerMessage } from '../packages/shared/src/protocol.js';
import { signInToPlay } from './account.js';
import { enter, watch } from './game.js';

// Its players enter the Outlands. See playwright.config.ts.
test.use({ baseURL: 'http://localhost:3102' });

test('the chest of a lair says why it is closed until it opens', async ({ page }) => {
  // The way to a lair is long and its miniboss strong, so this test brings chests to the player.
  // Players appear up to a tile away from the starting point, and here they stand on one of these.
  // The server does not know about them, so walking to one would lead through it.
  const chests = [511, 512].flatMap((x) => [511, 512].map((y) => ({ x, y })));
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket('**/ws', (ws) => {
    socket = ws;
    ws.connectToServer().onMessage((data) => {
      const message = decodeServerMessage(data as Buffer);
      if (message.t !== 'entered') return ws.send(data);
      for (const { x, y } of chests) message.tiles[y * message.width + x] = Tile.lairChest;
      ws.send(Buffer.from(encodeServerMessage(message)));
    });
  });
  const seen = watch(page);
  await signInToPlay(page.context());
  await page.goto('/');
  await enter(page, seen, 'Hero');

  const prompt = page.getByText('Opens when its guardian dies');
  await expect(prompt).toBeVisible();
  socket?.send(Buffer.from(encodeServerMessage({ t: 'chests', open: chests })));
  await expect(prompt).toBeHidden();
});
