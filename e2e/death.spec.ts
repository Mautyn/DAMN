import { expect, test, type WebSocketRoute } from '@playwright/test';
import { Kind, encodeServerMessage, type Death } from '../packages/shared/src/protocol.js';
import { signInToPlay } from './account.js';
import { enter, watch } from './game.js';

test('the death screen shows who did it and what was lost', async ({ page }, info) => {
  // Dying takes long, so this test announces it in place of the server.
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket('**/ws', (ws) => {
    socket = ws;
    ws.connectToServer();
  });
  const die = (death: Death) =>
    socket?.send(Buffer.from(encodeServerMessage({ t: 'died', ...death })));

  // The smallest screen, where everything still has to fit.
  await page.setViewportSize({ width: 640, height: 400 });
  const seen = watch(page);
  await signInToPlay(page.context());
  await page.goto('/');
  await enter(page, seen, 'Hero');
  await expect(page.locator('#vitals')).toContainText('Luck 1.0');

  const screen = page.getByRole('dialog', { name: 'You died' });
  await expect(screen).toBeHidden();
  // A key held at the moment of death does not close it.
  await page.keyboard.down('Space');
  die({
    killer: { kind: Kind['great-ghoul'], level: 7 },
    lost: { points: 134.2, luck: 10 },
    left: { points: 1207.8, luck: 90 },
    nemesis: { name: 'Krzywosad the Bonebreaker', kills: 1 },
  });
  await expect(screen).toBeVisible();
  await page.keyboard.up('Space');
  await page.keyboard.press('Enter');
  await expect(screen).toContainText('Killed by: Great ghoul, level 7');
  await expect(screen).toContainText('It is Krzywosad the Bonebreaker now');
  await expect(screen.getByRole('definition')).toHaveText(['1,207', '-135', '0.9', '-0.1']);
  await page.screenshot({ path: info.outputPath('small.png') });
  const box = await screen.boundingBox();
  expect(box?.y).toBeGreaterThanOrEqual(0);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(400);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: info.outputPath('death.png') });
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(screen).toBeHidden();

  // Nothing is left to lose, and Escape closes it without opening the settings.
  die({ killer: null, lost: { points: 0, luck: 0 }, left: { points: 0, luck: 50 }, nemesis: null });
  await expect(screen).toContainText('Drowned in deep water');
  await expect(screen).not.toContainText('evenge');
  await expect(screen.getByRole('definition')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(screen).toBeHidden();
  await expect(page.getByRole('dialog')).toBeHidden();
});
