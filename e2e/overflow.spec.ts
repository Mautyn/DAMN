import { expect, test, type WebSocketRoute } from '@playwright/test';
import { OverflowStage } from '../packages/shared/src/overflow.js';
import { encodeServerMessage } from '../packages/shared/src/protocol.js';
import { signInToPlay } from './account.js';
import { enter, watch } from './game.js';

// Its players enter the Outlands. See playwright.config.ts.
test.use({ baseURL: 'http://localhost:3102' });

test('a well that overflows announces itself', async ({ page }) => {
  // The first one comes after minutes and far from the start, so this test brings the news itself.
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket('**/ws', (ws) => {
    socket = ws;
    ws.connectToServer().onMessage((data) => ws.send(data));
  });
  const seen = watch(page);
  await signInToPlay(page.context());
  await page.goto('/');
  await enter(page, seen, 'Hero');

  const announce = (stage: OverflowStage) =>
    socket?.send(
      Buffer.from(encodeServerMessage({ t: 'overflow', well: { x: 520.5, y: 505.5, stage } })),
    );
  announce(OverflowStage.rumble);
  await expect(page.getByText('A well is about to overflow')).toBeVisible();
  announce(OverflowStage.second);
  await expect(page.getByText('wave 2 of 3')).toBeVisible();
  // It leaves the screen to the fight.
  await expect(page.locator('#overflow')).toBeHidden();
});
