import { expect, test } from '@playwright/test';
import { signIn } from './account.js';

test('the start page draws the scene and connects to the server', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await signIn(context);
  await page.goto('/');
  await expect(page.locator('#status')).toHaveText('Work in progress. Online: 1');
  await expect(page.locator('canvas:not(.minimap)')).toBeVisible();

  const second = await context.newPage();
  await second.goto('/');
  await expect(page.locator('#status')).toHaveText('Work in progress. Online: 2');
  await second.close();
  await expect(page.locator('#status')).toHaveText('Work in progress. Online: 1');

  expect(errors).toEqual([]);
});
