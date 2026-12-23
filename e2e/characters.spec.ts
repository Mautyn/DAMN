import { expect, test } from '@playwright/test';
import { signIn } from './account.js';
import { choose } from './game.js';

test('a player fills the three slots and deletes a character', async ({ page, context }) => {
  await signIn(context);
  await page.goto('/');

  const add = async (slot: number, className: string, name: string) => {
    await page.getByRole('button', { name: `Create a character in slot ${slot}` }).click();
    await page.locator('label', { hasText: className }).click();
    await expect(page.getByRole('radio', { name: className })).toBeChecked();
    await page.getByLabel('Name', { exact: true }).fill(name);
    await page.getByRole('button', { name: 'Create', exact: true }).click();
    await expect(page.getByRole('button', { name: `Play ${name}` })).toBeVisible();
  };
  /** Nothing has to be scrolled to on the smallest screen. */
  const fits = () => page.locator('#menu').evaluate((e) => e.scrollHeight <= e.clientHeight);
  await page.setViewportSize({ width: 640, height: 400 });
  await page.getByRole('button', { name: 'Create a character in slot 1' }).click();
  expect(await fits()).toBe(true);
  await page.getByRole('button', { name: 'Back' }).click();

  await add(1, 'Archer', 'Borys');
  await add(2, 'Mage', 'Oleg');
  await add(3, 'Shade', 'Vesna');
  await expect(page.getByRole('button', { name: /^Create/ })).toHaveCount(0);
  expect(await fits()).toBe(true);
  const fourth = await context.request.post('/api/characters', {
    data: { slot: 4, class: 'mage', name: 'Extra' },
  });
  expect(fourth.status()).toBe(400);

  // The panel is about whoever is chosen, at first the newest one.
  const sheet = page.locator('.sheet');
  await expect(sheet.getByRole('heading')).toHaveText('Vesna');
  await choose(page, 'Oleg');
  await expect(sheet.getByRole('heading')).toHaveText('Oleg');
  await expect(sheet.getByRole('img', { name: 'Worn Staff' })).toBeVisible();
  await expect(sheet.locator('dl')).toContainText('Bosses beaten0 of 13');
  await expect(sheet.locator('dl')).toContainText('Last seenNowhere yet');
  await page.getByRole('button', { name: 'Delete Oleg' }).click();
  await page.getByLabel('Type Oleg to confirm').fill('Borys');
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await expect(page.getByRole('alert')).toHaveText('The name does not match.');
  await page.getByLabel('Type Oleg to confirm').fill('Oleg');
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await expect(page.getByRole('button', { name: 'Create a character in slot 2' })).toBeVisible();

  // The other characters survive a refresh.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play Borys' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose Vesna' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose Oleg' })).toHaveCount(0);

  // Whoever was played last is chosen next time, and the place where it was is known.
  await choose(page, 'Vesna');
  await page.getByRole('button', { name: 'Play Vesna' }).click();
  await expect(page.getByRole('complementary')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play Vesna' })).toBeVisible();
  await page.reload();
  await expect(sheet.locator('dl')).toContainText('Last seenWellrim');
});
