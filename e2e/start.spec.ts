import { expect, test } from '@playwright/test';

test('the start page draws the scene and connects to the server', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.goto('/');
  await expect(page.locator('#status')).toHaveText('Work in progress. Online: 1');
  await expect(page.locator('canvas')).toBeVisible();

  const second = await context.newPage();
  await second.goto('/');
  await expect(page.locator('#status')).toHaveText('Work in progress. Online: 2');
  await second.close();
  await expect(page.locator('#status')).toHaveText('Work in progress. Online: 1');

  expect(errors).toEqual([]);
});
