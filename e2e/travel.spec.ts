import { expect, test } from '@playwright/test';
import { Location } from '../packages/shared/src/location.js';
import { decodeServerMessage, type Snapshot } from '../packages/shared/src/protocol.js';
import { signInToPlay } from './account.js';

test('a player goes through the well, walks there and teleports back', async ({ page }, info) => {
  const entered: { self: number; location: Location }[] = [];
  let connections = 0;
  let last: Snapshot | undefined;
  page.on('websocket', (ws) => {
    connections++;
    ws.on('framereceived', ({ payload }) => {
      const message = decodeServerMessage(payload as Buffer);
      if (message.t === 'entered') entered.push(message);
      if (message.t === 'snapshot') last = message;
    });
  });
  const locations = () => entered.map(({ location }) => location);
  await signInToPlay(page.context());
  await page.goto('/');
  await page.getByRole('button', { name: 'Play Hero' }).click();
  await expect.poll(() => last?.y).toBeGreaterThan(0);

  // The well stands right above the starting point.
  const prompt = page.getByText('G: Outlands');
  await expect(prompt).toBeHidden();
  await page.keyboard.down('KeyW');
  await expect(prompt).toBeVisible();
  await page.screenshot({ path: info.outputPath('well.png') });
  // Still walking, so some steps are on their way when the journey begins.
  await page.keyboard.press('KeyG');
  await expect.poll(locations).toEqual([Location.town, Location.outlands]);
  await expect(prompt).toBeHidden();
  await page.keyboard.up('KeyW');

  // The character obeys in the new place.
  const { x: start = NaN } = last ?? {};
  await page.keyboard.down('KeyA');
  await expect.poll(() => last?.x).toBeLessThan(start - 2);
  await page.keyboard.up('KeyA');

  await page.keyboard.press('KeyR');
  const charge = page.getByRole('progressbar', { name: 'Teleport to town' });
  await expect(charge).toBeVisible();
  // Walking stops it.
  await page.keyboard.down('KeyD');
  await expect(charge).toBeHidden();
  await page.keyboard.up('KeyD');
  expect(locations()).toEqual([Location.town, Location.outlands]);

  await page.keyboard.press('KeyR');
  await expect(charge).toBeVisible();
  await page.screenshot({ path: info.outputPath('teleport.png') });
  await expect.poll(locations).toEqual([Location.town, Location.outlands, Location.town]);
  await expect(charge).toBeHidden();
  await page.screenshot({ path: info.outputPath('town.png') });

  expect(new Set(entered.map(({ self }) => self)).size).toBe(1);
  expect(connections).toBe(1);
});
