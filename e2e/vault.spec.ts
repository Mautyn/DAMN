import { expect, test } from '@playwright/test';
import { Location } from '../packages/shared/src/location.js';
import { signInToPlay } from './account.js';
import { enter, walk, walkTo, watch } from './game.js';

for (const [width, height] of [
  [1280, 720],
  [640, 400],
] as const)
  test(`one character stores an item that another takes in ${width} × ${height}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height });
    const seen = watch(page);
    await signInToPlay(page.context());
    const second = await page.context().request.post('/api/characters', {
      data: { slot: 2, class: 'mage', name: 'Friend' },
    });
    expect(second.status()).toBe(201);
    await page.goto('/');

    const item = page.getByRole('article');
    const chest = page.getByRole('region', { name: 'Chest' });
    const backpack = page.getByRole('group', { name: 'Backpack' });
    const pickaxe = { name: 'Worn Pickaxe' };
    const seenText = (text: string) => () => page.getByText(text).isVisible();

    /** From the start of the town through the door of the vault and up to the chest. */
    async function openChest() {
      // Between the well and the lamps, above the stalls.
      await walkTo(page, seen, 'y', 17.3);
      await walkTo(page, seen, 'x', 17.5, 1.2);
      await walk(page, 'KeyW', seenText('G: Vault'));
      await page.keyboard.press('KeyG');
      await expect.poll(() => seen.location).toBe(Location.vault);
      await walk(page, 'KeyW', seenText('G: Open the chest'));
      await page.keyboard.press('KeyG');
      await expect(chest).toBeVisible();
    }

    await enter(page, seen, 'Hero');
    await openChest();
    await page
      .getByRole('group', { name: 'Equipment' })
      .getByRole('button', pickaxe)
      .dragTo(chest.getByRole('button', { name: 'Empty chest slot' }).first());
    await expect(chest.getByRole('button', pickaxe)).toBeVisible();
    await chest.getByRole('button', pickaxe).hover();
    await expect(item.getByText('Double-click to take')).toBeVisible();
    await page.screenshot({ path: info.outputPath('chest.png') });
    // Both windows fit on the screen.
    for (const part of [chest, item]) {
      const box = await part.boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual(0);
      expect(box?.y).toBeGreaterThanOrEqual(0);
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height);
    }
    await page.keyboard.press('Escape');
    await expect(chest).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
    await page.screenshot({ path: info.outputPath('vault.png') });
    await page.keyboard.press('KeyG');
    await expect(chest).toBeVisible();
    // Walking away closes it, and the hatch leads back to town.
    await walk(page, 'KeyS', seenText('G: Wellrim'));
    await expect(chest).toBeHidden();
    await page.screenshot({ path: info.outputPath('hatch.png') });

    // Ctrl and a click move an item to the chest and back at once.
    await walk(page, 'KeyW', seenText('G: Open the chest'));
    await page.keyboard.press('KeyG');
    const quickly = { modifiers: ['Control'] as 'Control'[] };
    await chest.getByRole('button', pickaxe).click(quickly);
    await expect(backpack.getByRole('button', pickaxe)).toBeVisible();
    await backpack.getByRole('button', pickaxe).click(quickly);
    await expect(chest.getByRole('button', pickaxe)).toBeVisible();

    // The chest has more pages. Tab turns them while the mouse is over the chest.
    const turnTo = (number: number) => chest.getByRole('button', { name: `Chest page ${number}` });
    await turnTo(6).click();
    await expect(chest.getByRole('button', pickaxe)).toBeHidden();
    await expect(chest.getByRole('button', { name: 'Empty chest slot' })).toHaveCount(24);
    await turnTo(1).click();
    await chest.getByRole('button', pickaxe).hover();
    await page.mouse.down();
    // The number of a page does nothing to an item held over it.
    await turnTo(6).hover();
    await expect(turnTo(1)).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Shift+Tab');
    await expect(turnTo(6)).toHaveAttribute('aria-pressed', 'true');
    const last = chest.getByRole('button', { name: 'Empty chest slot' }).last();
    await last.hover();
    await page.mouse.up();
    await expect(chest.getByRole('button', pickaxe)).toBeVisible();
    await page.screenshot({ path: info.outputPath('last-page.png') });
    // Storing puts it on the open page.
    await chest.getByRole('button', pickaxe).click(quickly);
    await turnTo(3).click();
    await backpack.getByRole('button', pickaxe).click(quickly);
    await expect(chest.getByRole('button', pickaxe)).toBeVisible();
    await expect(turnTo(3)).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await enter(page, seen, 'Friend');
    await openChest();
    await chest.getByRole('button', pickaxe).dblclick();
    await expect(backpack.getByRole('button', pickaxe)).toBeVisible();
    await expect(chest.getByRole('button', pickaxe)).toHaveCount(0);
  });
