import { expect, test } from '@playwright/test';
import { signInToPlay } from './account.js';
import { enter, walk, walkTo, watch } from './game.js';

/** The middle of the board. Its prompt appears up to 2.4 tiles to either side. */
const BOARD_X = 31.5;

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

    const board = page.getByRole('dialog', { name: 'Ranking' });
    // Between the well and the lamps, above the stalls, and up to the board.
    await walkTo(page, seen, 'y', 17.3);
    await walkTo(page, seen, 'x', BOARD_X, 1.2);
    await walk(page, 'KeyW', () => page.getByText('G: Read the ranking').isVisible());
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
