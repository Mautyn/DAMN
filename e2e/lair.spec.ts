import { expect, test, type WebSocketRoute } from '@playwright/test';
import { Tile } from '../packages/shared/src/map.js';
import { decodeServerMessage, encodeServerMessage } from '../packages/shared/src/protocol.js';
import { signInToPlay } from './account.js';
import { enter, watch } from './game.js';

// Its players enter the Outlands. See playwright.config.ts.
test.use({ baseURL: 'http://localhost:3102' });

test('the chest of a lair says why it is closed until it opens', async ({ page }) => {
  // The way to a lair is long and its miniboss strong, so this test brings a chest to the player.
  const chest = { x: 256, y: 254 };
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket('**/ws', (ws) => {
    socket = ws;
    ws.connectToServer().onMessage((data) => {
      const message = decodeServerMessage(data as Buffer);
      if (message.t !== 'entered') return ws.send(data);
      message.tiles[chest.y * message.width + chest.x] = Tile.lairChest;
      ws.send(Buffer.from(encodeServerMessage(message)));
    });
  });
  const seen = watch(page);
  await signInToPlay(page.context());
  await page.goto('/');
  await enter(page, seen, 'Hero');

  const prompt = page.getByText('Opens when its guardian dies');
  // Players appear up to a tile away from the starting point.
  await page.keyboard.down('w');
  await expect(prompt).toBeVisible();
  await page.keyboard.up('w');
  socket?.send(Buffer.from(encodeServerMessage({ t: 'chests', open: [chest] })));
  await expect(prompt).toBeHidden();
});
