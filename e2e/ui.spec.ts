import { expect, test, type Page } from '@playwright/test';

/** Visible controls that would look like the browser's own ones. */
const nativeControls = (page: Page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    if (![...document.fonts].some((f) => f.status === 'loaded')) return ['the font is not loaded'];
    return [...document.querySelectorAll('button, input, select, textarea')]
      .filter((control) => {
        const { appearance, fontFamily } = getComputedStyle(control);
        return appearance !== 'none' || !fontFamily.includes('Well Damn');
      })
      .map((control) => control.outerHTML);
  });

for (const [width, height] of [
  [1920, 1080],
  [1280, 720],
  [640, 400],
] as const)
  test(`the login form is pixel art and fits in ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.getByRole('button', { name: 'Create an account' }).click();
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('alert')).toHaveText('Enter a valid email address.');
    expect(await nativeControls(page)).toEqual([]);

    const form = page.locator('#login');
    expect(await form.evaluate((e) => e.scrollHeight <= e.clientHeight)).toBe(true);
    const box = await form.boundingBox();
    expect(box?.y).toBeGreaterThanOrEqual(0);
  });

test('the gallery shows every component', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:3101/gallery.html');

  const item = page.getByRole('article');
  await expect(item.getByRole('heading', { name: 'Gallows Bow' })).toBeVisible();
  await expect(item.locator('.better')).toHaveText('+6');
  await expect(item.locator('.worse')).toHaveText('-0.1');
  await expect(page.getByRole('progressbar', { name: 'Health' })).toHaveText('312/376');

  const slot = page.getByRole('button', { name: 'Ring' }).last();
  await slot.click();
  await expect(slot).toHaveAttribute('aria-pressed', 'true');

  expect(await nativeControls(page)).toEqual([]);
  expect(errors).toEqual([]);
});
