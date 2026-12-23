import { expect, test } from '@playwright/test';
import { decodeClientMessage, type ClientMessage } from '../packages/shared/src/protocol.js';
import { signInToPlay } from './account.js';
import { enter, PLAYER, watch } from './game.js';

test('the camera turns, and walking and shooting follow the screen', async ({ page }, info) => {
  const seen = watch(page);
  const sent: ClientMessage[] = [];
  page.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      const message = decodeClientMessage(payload as Buffer);
      if (message) sent.push(message);
    }),
  );
  const walkUp = async () => {
    sent.length = 0;
    await page.keyboard.down('KeyW');
    await expect.poll(() => sent.filter(({ t }) => t === 'move').length).toBeGreaterThan(0);
    await page.keyboard.up('KeyW');
    const move = sent.findLast(({ t }) => t === 'move');
    if (move?.t !== 'move') throw new Error('The character did not walk');
    return move;
  };

  await signInToPlay(page.context());
  await page.goto('/');
  await enter(page, seen, 'Hero');
  expect(await walkUp()).toMatchObject({ x: 0, y: -1 });

  await page.keyboard.down('KeyE');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyE');
  // Until it stops.
  await page.waitForTimeout(300);
  const { x, y } = await walkUp();
  // As fast as before, but somewhere between two sides of the world.
  expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(1);
  expect(Math.abs(x)).toBeGreaterThan(0.1);
  await page.screenshot({ path: info.outputPath('turned.png') });

  await page.keyboard.press('KeyZ');
  await page.waitForTimeout(1000);
  expect(await walkUp()).toMatchObject({ x: 0, y: -1 });
});

test.describe('outside town', () => {
  // Its players enter the Outlands, because nobody shoots in town. See playwright.config.ts.
  test.use({ baseURL: 'http://localhost:3102' });

  test('shots fly to the mouse while the camera is turned', async ({ page }) => {
    const seen = watch(page);
    const sent: ClientMessage[] = [];
    page.on('websocket', (ws) =>
      ws.on('framesent', ({ payload }) => {
        const message = decodeClientMessage(payload as Buffer);
        if (message) sent.push(message);
      }),
    );
    await signInToPlay(page.context());
    await page.goto('/');
    await enter(page, seen, 'Hero');
    await page.keyboard.down('KeyQ');
    await page.waitForTimeout(400);
    await page.keyboard.up('KeyQ');
    await page.waitForTimeout(300);

    // To the right of the character, at the level of its hands.
    await page.mouse.move(PLAYER.x + 200, PLAYER.y - 24);
    await page.mouse.down();
    await expect.poll(() => seen.shots).toBeGreaterThan(0);
    await page.mouse.up();
    await page.keyboard.down('KeyD');
    await expect.poll(() => sent.some(({ t }) => t === 'move')).toBe(true);
    await page.keyboard.up('KeyD');

    const shot = sent.find(({ t }) => t === 'shoot');
    const move = sent.findLast(({ t }) => t === 'move');
    if (shot?.t !== 'shoot' || move?.t !== 'move') throw new Error('Nothing was sent');
    const walked = Math.atan2(move.y, move.x);
    expect(Math.abs(walked)).toBeGreaterThan(0.1);
    expect(Math.cos(shot.angle - walked)).toBeGreaterThan(0.995);
  });
});
