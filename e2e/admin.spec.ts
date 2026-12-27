import { expect, test, type Page } from '@playwright/test';

/** The demo, where the address makes an admin. On the server only the database can. */
test.use({ baseURL: 'http://localhost:3103' });

async function play(page: Page, path: string) {
  await page.goto(path);
  const create = page.getByRole('button', { name: 'Create a character in slot 1' });
  await create.click({ timeout: 40_000 });
  await page.getByRole('textbox', { name: 'Name' }).fill('Hero');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.getByRole('button', { name: 'Play Hero' }).click();
  await expect(page.getByRole('progressbar', { name: 'Health' })).toHaveText('150/150');
}

for (const [width, height] of [
  [1280, 720],
  [640, 400],
] as const)
  test(`an admin tests the game in ${width} × ${height}`, async ({ page }, info) => {
    test.setTimeout(200_000);
    await page.setViewportSize({ width, height });
    const shoot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
    await play(page, '/DAMN/?admin');
    const dialog = page.getByRole('dialog', { name: 'Admin' });
    const status = dialog.getByRole('status');
    const press = (name: string) => dialog.getByRole('button', { name, exact: true }).click();
    const fits = async () => {
      const box = await dialog.evaluate((e) => [
        e.scrollWidth - e.clientWidth,
        e.scrollHeight - e.clientHeight,
      ]);
      expect(Math.max(...box)).toBeLessThanOrEqual(0);
    };

    await page.getByRole('button', { name: 'Admin (F2)' }).click();
    await press('Max stats');
    await dialog.getByRole('switch', { name: 'Immortal' }).click();
    await expect(dialog.getByRole('switch', { name: 'Immortal' })).toHaveText('On');
    await fits();
    await shoot('hero');
    // The highest health of a warrior, and 25 elixirs.
    await expect(page.getByRole('progressbar', { name: 'Health' })).toHaveText('1750/1750');

    await press('Items');
    await press('Rings');
    await fits();
    await shoot('items');
    await dialog.locator('.found .slot').first().click();
    await expect(status).toContainText('is in your backpack');
    await dialog.getByRole('textbox', { name: 'Search items' }).fill('no such thing');
    await expect(dialog.getByText('Nothing found.')).toBeVisible();

    await press('Travel');
    await fits();
    await shoot('travel');
    await press('Blacklands');
    await expect(dialog).toBeHidden();
    await expect(page.locator('.side-panel .place')).toContainText('Blacklands');
    await shoot('blacklands');

    await page.keyboard.press('F2');
    await press('Travel');
    await dialog.getByRole('region', { name: 'Sunken Crypt' }).getByText('Boss').click();
    await expect(page.locator('.side-panel .place')).toContainText('Sunken Crypt');
    await page.waitForTimeout(1000);
    await shoot('boss');
    await page.keyboard.press('F2');
    await expect(dialog.getByRole('button', { name: 'To the boss' })).toBeVisible();
    await fits();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

test('nobody else sees the panel', async ({ page }) => {
  test.setTimeout(120_000);
  await play(page, '/DAMN/');
  await page.keyboard.press('F2');
  await expect(page.getByRole('dialog', { name: 'Admin' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Admin (F2)' })).toBeHidden();
});
