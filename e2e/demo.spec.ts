import { expect, test, type Page } from '@playwright/test';

/** Served from a subdirectory by a server that has only files, like GitHub Pages. */
test.use({ baseURL: 'http://localhost:3103' });

const health = (page: Page) => page.getByRole('progressbar', { name: 'Health' });

test('the demo runs without a server and keeps the character', async ({ page, context }, info) => {
  test.setTimeout(60_000);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  page.on('websocket', (ws) => problems.push(`WebSocket ${ws.url()}`));

  await page.goto('/DAMN/?start=outlands');
  await page
    .getByRole('button', { name: 'Create a character in slot 1' })
    .click({ timeout: 20_000 });
  await page.getByRole('textbox', { name: 'Name' }).fill('Hero');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play Hero' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Demo: you play alone')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Log out' })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('menu.png') });

  await page.reload();
  await page.getByRole('button', { name: 'Play Hero' }).click({ timeout: 20_000 });
  await expect(health(page)).toBeVisible();
  const second = await context.newPage();
  await second.goto('/DAMN/');
  await expect(second.getByRole('status')).toContainText('open in another tab');
  await second.close();

  // Towards the monsters, but not past them, and then they come and shoot.
  const full = await health(page).textContent();
  await page.keyboard.down('KeyD');
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(1800);
  await page.keyboard.up('KeyD');
  await page.keyboard.up('KeyS');
  await expect(health(page)).not.toHaveText(full ?? '', { timeout: 20_000 });
  await page.screenshot({ path: info.outputPath('world.png') });

  expect(problems).toEqual([]);
});
