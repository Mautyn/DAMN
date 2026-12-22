import { expect, test } from '@playwright/test';
import { newAccount, signInToPlay } from './account.js';

test('a new player registers, plays, logs out and logs in again', async ({ page }) => {
  const { email, nickname, password } = newAccount();
  const play = page.getByRole('button', { name: 'Play' });
  const alert = page.getByRole('alert');

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await expect(play).toBeHidden();

  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Nickname').fill('not allowed!');
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(alert).toContainText('A nickname has 3 to 16 characters');
  await page.getByLabel('Nickname').fill(nickname);
  await page.getByRole('button', { name: 'Create account' }).click();

  await page.getByRole('button', { name: 'Create a character in slot 1' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Hero');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await play.click();
  await expect(play).toBeHidden();
  await expect(page.locator('#login')).toBeHidden();

  // The session survives a refresh.
  await page.reload();
  await expect(play).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await expect(play).toBeHidden();

  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('wrong password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(alert).toHaveText('Wrong email or password.');
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(play).toBeVisible();
});

test('logging out in one tab ends the game in another', async ({ page, context }) => {
  await signInToPlay(context);
  await page.goto('/');
  await page.getByRole('button', { name: 'Play' }).click();

  const other = await context.newPage();
  await other.goto('/');
  await other.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
});
