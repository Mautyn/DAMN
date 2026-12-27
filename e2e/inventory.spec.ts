import { expect, test, type Locator, type Page } from '@playwright/test';
import { signInToPlay } from './account.js';
import { enter, walkTo, watch } from './game.js';

/** What stands next to a bag. */
const PROMPT = 'Double-click loot to take it';

/** Holds an item over the game, to the left of the player. */
async function holdOverGame(page: Page, item: Locator) {
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  await item.hover();
  await page.mouse.down();
  await page.mouse.move(width / 3, height / 2, { steps: 3 });
}

async function dropOnGame(page: Page, item: Locator) {
  await holdOverGame(page, item);
  await page.mouse.up();
}

for (const [width, height] of [
  [1280, 720],
  [640, 400],
] as const)
  test(`items can be taken off, dropped, picked up and put on in ${width} × ${height}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height });
    const seen = watch(page);
    await signInToPlay(page.context());
    await page.goto('/');
    await enter(page, seen, 'Hero');

    const equipment = page.getByRole('group', { name: 'Equipment' });
    const backpack = page.getByRole('group', { name: 'Backpack' });
    const item = page.getByRole('article');
    const pickaxe = { name: 'Worn Pickaxe' };
    await expect(equipment.getByRole('button', { name: 'Worn Lantern' })).toBeVisible();

    // The mouse over an item is enough to see its stats. A click adds nothing to them.
    await equipment.getByRole('button', pickaxe).hover();
    await expect(item.getByRole('heading', pickaxe)).toBeVisible();
    await expect(item.getByText('Double-click to take off')).toBeVisible();
    await equipment.getByRole('button', pickaxe).click();
    await expect(item.getByRole('button')).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('hover.png') });
    await page.mouse.move(width / 3, height / 2);
    await expect(item).toBeHidden();
    await equipment.getByRole('button', pickaxe).hover();
    await expect(item).toBeVisible();
    // The description fits on the screen.
    const box = await item.boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height);
    await equipment.getByRole('button', pickaxe).dblclick();
    await expect(backpack.getByRole('button', pickaxe)).toBeVisible();
    await expect(equipment.getByRole('button', { name: 'No weapon' })).toBeVisible();
    await expect(item).toBeHidden();
    // The weapon, armour and ring that are missing leave their silhouettes, the backpack none.
    await expect(equipment.locator('.silhouette')).toHaveCount(3);
    await expect(backpack.locator('.silhouette')).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('silhouettes.png') });

    await dropOnGame(page, backpack.getByRole('button', pickaxe));
    await expect(backpack.getByRole('button', pickaxe)).toHaveCount(0);
    // Next to the bag there is no name, only what to do. What is inside is in the panel.
    const prompt = page.getByText(PROMPT);
    const bag = page.getByRole('group', { name: 'Bag' });
    await expect(prompt).toBeVisible();
    await expect(bag.getByRole('button', pickaxe)).toBeVisible();
    await page.screenshot({ path: info.outputPath('drop.png') });

    const bagY = seen.players.find(({ id }) => id === seen.self)?.y ?? NaN;
    // Too far to reach it, and back. Down, because a lamp may stand in the way on the sides.
    await page.keyboard.down('KeyS');
    await expect(prompt).toBeHidden();
    await expect(bag).toBeHidden();
    await page.keyboard.up('KeyS');
    await walkTo(page, seen, 'y', bagY, 0.5);
    await expect(prompt).toBeVisible();
    await bag.getByRole('button', pickaxe).dblclick();
    await expect(bag).toBeHidden();
    await backpack.getByRole('button', pickaxe).dblclick();
    await expect(equipment.getByRole('button', pickaxe)).toBeVisible();
  });

// A test of its own, because the slowest machines of CI have no time for both in one.
for (const [width, height] of [
  [1280, 720],
  [640, 400],
] as const)
  test(`items can be dragged and are saved in ${width} × ${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    const seen = watch(page);
    await signInToPlay(page.context());
    await page.goto('/');
    await enter(page, seen, 'Hero');

    const equipment = page.getByRole('group', { name: 'Equipment' });
    const backpack = page.getByRole('group', { name: 'Backpack' });
    const item = page.getByRole('article');
    const pickaxe = { name: 'Worn Pickaxe' };
    const prompt = page.getByText(PROMPT);

    // To the backpack, back again, and onto the ground.
    const free = backpack.getByRole('button', { name: 'Empty backpack slot' });
    await equipment.getByRole('button', pickaxe).dragTo(free.last());
    await expect(backpack.getByRole('button').last()).toHaveAccessibleName('Worn Pickaxe');
    // Dragging does not choose the item, and a weapon is no armour.
    await page.mouse.move(width / 3, height / 2);
    await expect(item).toBeHidden();
    await backpack
      .getByRole('button', pickaxe)
      .dragTo(equipment.getByRole('button', { name: 'No armour' }));
    await expect(backpack.getByRole('button', pickaxe)).toBeVisible();
    await backpack
      .getByRole('button', pickaxe)
      .dragTo(equipment.getByRole('button', { name: 'No weapon' }));
    await expect(equipment.getByRole('button', pickaxe)).toBeVisible();
    await holdOverGame(page, equipment.getByRole('button', pickaxe));
    await page.screenshot({ path: info.outputPath('drag.png') });
    await page.mouse.up();
    await expect(equipment.getByRole('button', { name: 'No weapon' })).toBeVisible();
    await expect(prompt).toBeVisible();
    // The key for wells and chests does not pick anything up.
    const bag = page.getByRole('group', { name: 'Bag' });
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(300);
    await expect(bag.getByRole('button', pickaxe)).toBeVisible();
    await bag.getByRole('button', pickaxe).dragTo(free.first());
    await expect(prompt).toBeHidden();
    await backpack
      .getByRole('button', pickaxe)
      .dragTo(equipment.getByRole('button', { name: 'No weapon' }));
    await expect(equipment.getByRole('button', pickaxe)).toBeVisible();

    // Everything is in the database.
    await page.reload();
    await enter(page, seen, 'Hero');
    await expect(equipment.getByRole('button', pickaxe)).toBeVisible();
    await expect(backpack.getByRole('button', { name: 'Empty backpack slot' })).toHaveCount(8);
  });

for (const [width, height] of [
  [1280, 720],
  [640, 400],
] as const)
  test(`one can choose from a bag with several items in ${width} × ${height}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height });
    const seen = watch(page);
    await signInToPlay(page.context());
    await page.goto('/');
    await enter(page, seen, 'Hero');

    const equipment = page.getByRole('group', { name: 'Equipment' });
    const backpack = page.getByRole('group', { name: 'Backpack' });
    const bag = page.getByRole('group', { name: 'Bag' });
    const item = page.getByRole('article');
    const pickaxe = { name: 'Worn Pickaxe' };
    // Whatever is dropped on one spot shares a bag.
    const lantern = { name: 'Worn Lantern' };
    for (const thing of [pickaxe, lantern]) {
      await dropOnGame(page, equipment.getByRole('button', thing));
      await expect(bag.getByRole('button', thing)).toBeVisible();
    }
    await expect(bag.getByRole('button')).toHaveCount(2);
    await bag.getByRole('button', pickaxe).hover();
    await expect(item.getByRole('heading', pickaxe)).toBeVisible();
    await bag.getByRole('button', lantern).hover();
    await expect(item.getByRole('heading', lantern)).toBeVisible();
    await page.screenshot({ path: info.outputPath('bag.png') });
    // The panel has room for a whole row.
    const row = await bag.boundingBox();
    expect((row?.y ?? 0) + (row?.height ?? 0)).toBeLessThanOrEqual(height);
    await bag.getByRole('button', lantern).dblclick();
    await expect(backpack.getByRole('button', lantern)).toBeVisible();
    await expect(bag.getByRole('button')).toHaveCount(1);
    await bag.getByRole('button', pickaxe).dragTo(backpack.getByRole('button').last());
    await expect(backpack.getByRole('button', pickaxe)).toBeVisible();
    await expect(bag).toBeHidden();
  });

for (const [width, height] of [
  [1280, 720],
  [640, 400],
] as const)
  test(`items change places with those on the ground in ${width} × ${height}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height });
    const seen = watch(page);
    await signInToPlay(page.context());
    await page.goto('/');
    await enter(page, seen, 'Hero');

    const equipment = page.getByRole('group', { name: 'Equipment' });
    const backpack = page.getByRole('group', { name: 'Backpack' });
    const bag = page.getByRole('group', { name: 'Bag' });
    const turnTo = (number: number) =>
      page.getByRole('button', { name: `Backpack page ${number}` });
    const pickaxe = { name: 'Worn Pickaxe' };
    const lantern = { name: 'Worn Lantern' };

    // The pickaxe goes to the second page. Its number does nothing to an item held over it, only
    // Tab turns the pages.
    await equipment.getByRole('button', pickaxe).hover();
    await page.mouse.down();
    await turnTo(2).hover();
    await expect(turnTo(1)).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab');
    await expect(turnTo(2)).toHaveAttribute('aria-pressed', 'true');
    await backpack.getByRole('button').nth(5).hover();
    await expect(backpack.locator('.target:visible')).toHaveCount(8);
    await page.mouse.up();
    await expect(backpack.getByRole('button').nth(5)).toHaveAccessibleName('Worn Pickaxe');
    await expect(backpack.getByRole('button')).toHaveCount(8);
    // Round and round.
    await page.keyboard.press('Tab');
    await expect(turnTo(3)).toHaveAttribute('aria-pressed', 'true');
    await expect(backpack.getByRole('button', pickaxe)).toBeHidden();
    await page.keyboard.press('Tab');
    await expect(turnTo(1)).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Shift+Tab');
    await backpack.getByRole('button', pickaxe).hover();
    await page.mouse.down();
    await page.keyboard.press('Tab');
    await backpack.getByRole('button').last().hover();
    await page.mouse.up();
    await expect(backpack.getByRole('button').last()).toHaveAccessibleName('Worn Pickaxe');
    // It stays there, with nothing around it.
    await page.reload();
    await enter(page, seen, 'Hero');
    await turnTo(3).click();
    await expect(backpack.getByRole('button').last()).toHaveAccessibleName('Worn Pickaxe');
    await expect(backpack.getByRole('button', { name: 'Empty backpack slot' })).toHaveCount(7);
    await backpack.getByRole('button', pickaxe).hover();
    await page.mouse.down();
    await page.keyboard.press('Shift+Tab');
    await backpack.getByRole('button').nth(5).hover();
    await page.mouse.up();
    await expect(backpack.getByRole('button').nth(5)).toHaveAccessibleName('Worn Pickaxe');

    // From the bag onto an item, and an item onto the bag.
    await dropOnGame(page, equipment.getByRole('button', lantern));
    await bag.getByRole('button', lantern).hover();
    await page.mouse.down();
    await backpack.getByRole('button', pickaxe).hover();
    await page.screenshot({ path: info.outputPath('swap.png') });
    await page.mouse.up();
    await expect(bag.getByRole('button', pickaxe)).toBeVisible();
    await expect(backpack.getByRole('button').nth(5)).toHaveAccessibleName('Worn Lantern');
    await backpack.getByRole('button', lantern).dragTo(bag.getByRole('button', pickaxe));
    await expect(backpack.getByRole('button').nth(5)).toHaveAccessibleName('Worn Pickaxe');
    await expect(bag.getByRole('button')).toHaveCount(1);

    // Straight from the bag into use, and Ctrl and a click to take something at once.
    await bag
      .getByRole('button', lantern)
      .dragTo(equipment.getByRole('button', { name: 'No class item' }));
    await expect(equipment.getByRole('button', lantern)).toBeVisible();
    await expect(bag).toBeHidden();
    await dropOnGame(page, equipment.getByRole('button', lantern));
    await bag.getByRole('button', lantern).click({ modifiers: ['Control'] });
    await expect(bag).toBeHidden();
    // It is on the first page, which opens to show it.
    await expect(turnTo(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(backpack.getByRole('button', lantern)).toBeVisible();
  });

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true });
  test('a tap shows an item and two taps take it off', async ({ page }) => {
    const seen = watch(page);
    await signInToPlay(page.context());
    await page.goto('/');
    await enter(page, seen, 'Hero');

    const item = page.getByRole('article');
    const pickaxe = page.getByRole('button', { name: 'Worn Pickaxe' });
    await pickaxe.tap();
    await expect(item.getByRole('heading', { name: 'Worn Pickaxe' })).toBeVisible();
    await pickaxe.tap();
    await expect(item).toBeHidden();
  });
});
