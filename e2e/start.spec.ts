import { expect, test } from '@playwright/test';

test('strona startowa rysuje scenę i łączy się z serwerem', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.goto('/');
  await expect(page.locator('#status')).toHaveText('Gra powstaje. Połączonych: 1');
  await expect(page.locator('canvas')).toBeVisible();

  const second = await context.newPage();
  await second.goto('/');
  await expect(page.locator('#status')).toHaveText('Gra powstaje. Połączonych: 2');
  await second.close();
  await expect(page.locator('#status')).toHaveText('Gra powstaje. Połączonych: 1');

  expect(errors).toEqual([]);
});
