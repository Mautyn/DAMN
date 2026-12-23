import { expect, test, type Page } from '@playwright/test';
import { signInToPlay } from './account.js';
import { enter, watch } from './game.js';

/** The middle of the board. Its prompt appears up to 2.4 tiles to either side. */
const BOARD_X = 31.5;

/** Holds a key until the condition holds. */
async function walk(page: Page, key: string, until: () => Promise<boolean> | boolean) {
  await page.keyboard.down(key);
  await expect.poll(until, { intervals: [20] }).toBe(true);
  await page.keyboard.up(key);
}

for (const [width, height] of [
  [1280, 720],
  [640, 400],
] as const)
  test(`the ranking board is read in town and anywhere in ${width} × ${height}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height });
    const seen = watch(page);
    await signInToPlay(page.context());
    await page.goto('/');
    await enter(page, seen, 'Hero');

    const me = () => seen.players.find(({ id }) => id === seen.self);
    const board = page.getByRole('dialog', { name: 'Ranking' });
    // Between the well and the lamps, above the stalls, and up to the board.
    await walk(page, 'KeyW', () => (me()?.y ?? Infinity) < 17.8);
    await walk(page, 'KeyD', () => (me()?.x ?? 0) > 31);
    // A slow page lets go of the key late, even as far as the next lamp, so the player goes back in
    // steps, each after the one before has ended.
    await expect(async () => {
      const before = me()?.x ?? NaN;
      await page.waitForTimeout(700);
      const x = me()?.x ?? NaN;
      expect(x).toBe(before);
      const away = BOARD_X - x;
      if (Math.abs(away) > 1.2)
        await page.keyboard.press(away > 0 ? 'KeyD' : 'KeyA', { delay: Math.abs(away) * 100 });
      expect(Math.abs(away)).toBeLessThanOrEqual(1.2);
      await page.keyboard.down('KeyW');
      try {
        await expect(page.getByText('G: Read the ranking')).toBeVisible({ timeout: 3000 });
      } finally {
        await page.keyboard.up('KeyW');
      }
    }).toPass({ intervals: [100], timeout: 40_000 });
    await page.keyboard.press('KeyG');
    await expect(board).toContainText('You have no points yet.');
    await page.screenshot({ path: info.outputPath('ranking.png') });
    const box = await board.boundingBox();
    expect(box?.y).toBeGreaterThanOrEqual(0);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height);

    await page.keyboard.press('Escape');
    await expect(board).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
    await page.keyboard.press('KeyB');
    await expect(board).toBeVisible();
    await page.keyboard.press('KeyB');
    await expect(board).toBeHidden();
    await page.getByRole('button', { name: 'Ranking' }).click();
    await expect(board).toBeVisible();
  });
