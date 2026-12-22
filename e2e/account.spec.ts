import { expect, test } from '@playwright/test';
import { newAccount, signIn, signInToPlay } from './account.js';
import { openMailbox } from './mailbox.js';

test('a new player registers, plays, logs out and logs in again', async ({ page }) => {
  const { email, nickname, password } = newAccount();
  const play = page.getByRole('button', { name: 'Play' });
  const alert = page.getByRole('alert');
  // The security policy of the page must not stop anything that the game needs.
  const blocked: string[] = [];
  page.on('console', (m) => {
    if (m.text().includes('Content Security Policy')) blocked.push(m.text());
  });

  const workers: string[] = [];
  page.on('worker', (worker) => workers.push(worker.url()));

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

  // The music is made in a worker, which starts after the first click.
  await expect.poll(() => workers.some((url) => url.includes('musicWorker'))).toBe(true);
  expect(blocked).toEqual([]);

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

test('a player confirms the email and recovers a forgotten password', async ({ page, context }) => {
  const mailbox = await openMailbox();
  try {
    const { email, nickname, password } = newAccount();
    await signIn(context, { email, nickname, password });
    const link = async (purpose: 'confirm' | 'reset') => {
      await expect.poll(() => mailbox.link(email, purpose)).toBeTruthy();
      return mailbox.link(email, purpose) ?? '';
    };
    await page.goto(await link('confirm'));
    const confirmation = page.getByRole('dialog', { name: 'Email address' });
    await expect(confirmation).toContainText('is confirmed');
    await confirmation.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Account' }).click();
    await expect(page.getByRole('dialog', { name: 'Account' })).toContainText('(confirmed)');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Log out' }).click();

    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await page.getByLabel('Email').fill(email);
    await page.getByRole('button', { name: 'Send me a link' }).click();
    await expect(page.locator('#login')).toContainText('the link is on its way');

    // Opened from the mail program, so in a new tab.
    const tab = await context.newPage();
    await tab.goto(await link('reset'));
    await expect(tab.getByRole('heading', { name: 'Set a new password' })).toBeVisible();
    expect(tab.url()).not.toContain('reset');
    await tab.getByLabel('Password').fill('password1');
    await tab.getByRole('button', { name: 'Set a new password' }).click();
    await expect(tab.getByRole('alert')).toContainText('too easy to guess');
    await tab.getByLabel('Password').fill('battery staple');
    await tab.getByRole('button', { name: 'Set a new password' }).click();
    await expect(tab.getByRole('button', { name: 'Log out' })).toBeVisible();
  } finally {
    await mailbox.close();
  }
});

test('a player changes the password and then deletes the account', async ({
  page,
  context,
  browser,
}) => {
  const account = newAccount();
  await signIn(context, account);
  await page.goto('/');
  const elsewhere = await browser.newContext();
  const other = await elsewhere.newPage();
  await other.goto('/');
  await other.getByLabel('Email').fill(account.email);
  await other.getByLabel('Password').fill(account.password);
  await other.getByRole('button', { name: 'Log in' }).click();
  await expect(other.getByRole('button', { name: 'Log out' })).toBeVisible();

  const dialog = page.getByRole('dialog', { name: 'Account' });
  await page.getByRole('button', { name: 'Account' }).click();
  await dialog.getByRole('button', { name: 'Change password' }).click();
  await dialog.getByLabel('Current').fill('wrong password');
  await dialog.getByLabel('New').fill('battery staple');
  await dialog.getByRole('button', { name: 'Change password' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('This is not your current password.');
  await dialog.getByLabel('Current').fill(account.password);
  await dialog.getByRole('button', { name: 'Change password' }).click();
  await expect(dialog).toContainText('Your password is changed.');
  await expect(dialog.getByRole('button', { name: 'Log out other browsers' })).toBeDisabled();
  await expect(other.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await elsewhere.close();

  await dialog.getByRole('button', { name: 'Delete account' }).click();
  await dialog.getByLabel('Password').fill('battery staple');
  await dialog.getByRole('button', { name: 'Delete account' }).click();
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password').fill('battery staple');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Wrong email or password.');
});
