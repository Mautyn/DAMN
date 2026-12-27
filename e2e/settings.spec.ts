import { expect, test, type Page } from '@playwright/test';
import { decodeClientMessage, type ClientMessage } from '../packages/shared/src/protocol.js';
import { signInToPlay } from './account.js';

const open = async (page: Page) => {
  await page.getByRole('button', { name: 'Settings' }).click();
  return page.getByRole('dialog', { name: 'Settings' });
};

test('settings survive a page refresh', async ({ page }) => {
  await page.goto('/');
  let dialog = await open(page);
  await dialog.getByRole('slider', { name: 'Music' }).fill('10');
  await dialog.getByRole('slider', { name: 'Effects' }).fill('0');
  await dialog.getByRole('slider', { name: 'Turn speed' }).fill('20');
  await dialog.getByRole('switch', { name: 'Others’ shots' }).click();
  await dialog.getByRole('switch', { name: 'Hero outline' }).click();
  await dialog.getByRole('button', { name: 'Up: W' }).click();
  await page.keyboard.press('ArrowUp');

  await page.reload();
  dialog = await open(page);
  await expect(dialog.getByRole('slider', { name: 'Music' })).toHaveValue('10');
  await expect(dialog.getByRole('slider', { name: 'Effects' })).toHaveValue('0');
  await expect(dialog.getByRole('slider', { name: 'Turn speed' })).toHaveValue('20');
  await expect(dialog.getByRole('switch', { name: 'Others’ shots' })).toBeChecked();
  await expect(dialog.getByRole('switch', { name: 'Hero outline' })).not.toBeChecked();
  await expect(dialog.getByRole('button', { name: 'Up: Arrow Up' })).toBeVisible();
});

test('a key of browser shortcuts is refused with a reason', async ({ page }) => {
  await page.goto('/');
  const dialog = await open(page);
  await dialog.getByRole('button', { name: 'Heal: F' }).click();
  await page.keyboard.press('ControlLeft');
  await expect(dialog.getByRole('alert')).toHaveText('Control Left cannot be used');
  await dialog.getByRole('button', { name: 'Heal: F' }).click();
  await expect(dialog.getByRole('alert')).toBeEmpty();
  await page.keyboard.press('KeyH');
  await expect(dialog.getByRole('button', { name: 'Heal: H' })).toBeVisible();
});

test('escape cancels choosing a key before it closes the window', async ({ page }) => {
  await page.goto('/');
  // Escape works only once the game has loaded.
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
  await page.keyboard.press('Escape');
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('button', { name: 'Left: A' }).click();
  await page.keyboard.press('Escape');
  await expect(dialog.getByRole('button', { name: 'Left: A' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

for (const [width, height] of [
  [1280, 720],
  [640, 400],
] as const)
  test(`the settings window fits in ${width} × ${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.getByRole('button', { name: 'Create an account' }).click();
    await page.screenshot({ path: info.outputPath('corner.png') });
    const dialog = await open(page);
    await page.screenshot({ path: info.outputPath('settings.png') });
    expect(await dialog.evaluate((e) => e.scrollHeight <= e.clientHeight)).toBe(true);
    expect(await dialog.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  });

test('the game follows the chosen keys and projectile setting', async ({ page }) => {
  const sent: ClientMessage[] = [];
  page.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      const message = decodeClientMessage(payload as Buffer);
      if (message) sent.push(message);
    }),
  );
  const last = (t: ClientMessage['t']) => sent.findLast((message) => message.t === t);

  await signInToPlay(page.context());
  await page.goto('/');
  // The button in the corner gives way to the one of this screen.
  await expect(page.getByRole('button', { name: 'Play Hero' })).toBeVisible();
  const dialog = await open(page);
  await dialog.getByRole('switch', { name: 'Others’ shots' }).click();
  await dialog.getByRole('button', { name: 'Right: D' }).click();
  await page.keyboard.press('KeyL');
  await dialog.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('button', { name: 'Play Hero' }).click();
  await expect.poll(() => last('showProjectiles')).toEqual({ t: 'showProjectiles', show: true });
  await page.keyboard.down('KeyL');
  await expect.poll(() => last('move')).toEqual({ t: 'move', x: 1, y: 0 });
  await page.keyboard.up('KeyL');

  // While the window is open the character stands still.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  const moves = () => sent.filter(({ t }) => t === 'move').length;
  const before = moves();
  await page.keyboard.down('KeyL');
  await page.waitForTimeout(300);
  expect(moves()).toBe(before);
  await page.keyboard.up('KeyL');

  await dialog.getByRole('switch', { name: 'Others’ shots' }).click();
  await expect.poll(() => last('showProjectiles')).toEqual({ t: 'showProjectiles', show: false });
});
