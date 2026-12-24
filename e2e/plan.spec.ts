import { expect, test, type Page } from '@playwright/test';
import { signIn } from './account.js';

const column = (page: Page, name: string) => page.getByRole('region', { name });

test('guests read the plan, and players suggest and react', async ({ page, context }, info) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));

  await page.goto('/plan');
  await expect(page.getByText('Log in to the game to suggest and react.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Suggest a change' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Good idea' }).first()).toBeDisabled();
  const done = column(page, 'Done').getByRole('article');
  await expect(done).toHaveCount(12);
  await column(page, 'Done').getByRole('button', { name: 'Show all' }).click();
  expect(await done.count()).toBeGreaterThan(12);
  await expect(column(page, 'Done').getByRole('heading', { name: 'This board' })).toBeVisible();

  await signIn(context);
  await page.goto('/');
  const opened = context.waitForEvent('page');
  await page.getByRole('button', { name: 'Plan' }).click();
  const plan = await opened;
  await plan.getByRole('button', { name: 'Suggest a change' }).click();
  const dialog = plan.getByRole('dialog', { name: 'Suggest a change' });
  await dialog.getByLabel('Title').fill('ab');
  await dialog.getByRole('button', { name: 'Send' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('A title has 3 to 60 characters.');
  await dialog.getByLabel('Title').fill('Więcej studni');
  await dialog.getByLabel('Details').fill('<b>Closer</b> to the start.');
  await plan.screenshot({ path: info.outputPath('dialog.png') });
  await dialog.getByRole('button', { name: 'Send' }).click();
  await expect(dialog).toBeHidden();

  const card = column(plan, 'Proposed').getByRole('article').filter({ hasText: 'Więcej studni' });
  await expect(card).toContainText('<b>Closer</b> to the start.');
  await expect(card).toContainText('Suggested by e2e-');
  // Only an admin moves cards.
  await expect(card.getByRole('button', { name: 'Move to' })).toHaveCount(0);

  await card.getByRole('button', { name: 'Love it: 0' }).click();
  const love = card.getByRole('button', { name: 'Love it: 1' });
  await expect(love).toHaveAttribute('aria-pressed', 'true');
  await expect(love).toBeFocused();
  await plan.reload();
  await love.click();
  await expect(card.getByRole('button', { name: 'Love it: 0' })).toBeVisible();

  await card.getByRole('button', { name: 'Delete' }).click();
  await card.getByRole('button', { name: 'Sure?' }).click();
  await expect(card).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('an admin moves a proposal', async ({ page, context }, info) => {
  await signIn(context);
  const { id } = await (
    await context.request.post('/api/plan', { data: { title: 'To be moved', text: '' } })
  ).json();
  // Only the database can make an admin, so the page is told that this player is one.
  await page.route('**/api/plan', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), role: 'admin' } });
  });
  await page.goto('/plan');
  const card = column(page, 'Proposed').getByRole('article').filter({ hasText: 'To be moved' });
  await page.screenshot({ path: info.outputPath('admin.png') });
  const request = page.waitForRequest('**/api/plan/move');
  await card.getByRole('button', { name: 'Move to Queued' }).click();
  expect((await request).postDataJSON()).toEqual({ card: id, status: 'queued' });
  // The server knows better.
  await expect(page.getByRole('status')).toHaveText('Only an admin can move cards.');
});

for (const [width, height] of [
  [1920, 1080],
  [1280, 720],
  [768, 1024],
  [360, 740],
] as const)
  test(`the plan fits in ${width} × ${height}`, async ({ page, context }, info) => {
    await page.setViewportSize({ width, height });
    await signIn(context);
    const words = { title: 'W'.repeat(60), text: 'W'.repeat(500) };
    expect((await context.request.post('/api/plan', { data: words })).status()).toBe(201);
    await page.goto('/plan');
    await expect(
      column(page, 'Proposed').getByRole('heading', { name: words.title }),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath('plan.png') });
    // The page scrolls only down.
    const hidden = () =>
      page.evaluate(() => {
        const elements = [document.documentElement, ...document.querySelectorAll('.card, dialog')];
        return Math.max(...elements.map((e) => e.scrollWidth - e.clientWidth));
      });
    expect(await hidden()).toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: 'Suggest a change' }).click();
    expect(await hidden()).toBeLessThanOrEqual(0);
    const box = await page.getByRole('dialog').boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
    const [card] = (await (await context.request.get('/api/plan')).json()).cards.filter(
      (c: { isOwn: boolean }) => c.isOwn,
    );
    await context.request.post('/api/plan/delete', { data: { card: card.id } });
  });

test.describe('in the demo', () => {
  test.use({ baseURL: 'http://localhost:3103' });

  test('suggestions stay in the browser', async ({ page, context }) => {
    test.setTimeout(120_000);
    // Both pages can be open at once.
    const game = await context.newPage();
    await game.goto('/DAMN/');
    await page.goto('/DAMN/plan');
    await page.getByRole('button', { name: 'Suggest a change' }).click({ timeout: 40_000 });
    await expect(page.getByText('Demo: only you see')).toBeVisible();
    await page.getByLabel('Title').fill('More wells');
    await page.getByRole('button', { name: 'Send' }).click();
    const card = page.getByRole('article').filter({ hasText: 'More wells' });
    await card.getByRole('button', { name: 'Good idea: 0' }).click();
    await expect(card.getByRole('button', { name: 'Good idea: 1' })).toBeVisible();
    await page.reload();
    await expect(card.getByRole('button', { name: 'Good idea: 1' })).toBeVisible({
      timeout: 40_000,
    });
    await page.getByRole('link', { name: 'To the game' }).click();
    await expect(page).toHaveURL(/\/DAMN\/$/);
  });
});
