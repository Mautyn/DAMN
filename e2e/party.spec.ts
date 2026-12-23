import { expect, test, type Browser } from '@playwright/test';
import { Location } from '../packages/shared/src/location.js';
import { signIn } from './account.js';
import { enter, watch } from './game.js';

/** A player with an own account and browser, in town. */
async function play(browser: Browser, name: string, classId: string) {
  const context = await browser.newContext();
  await signIn(context);
  const response = await context.request.post('/api/characters', {
    data: { slot: 1, class: classId, name },
  });
  expect(response.status()).toBe(201);
  const page = await context.newPage();
  const seen = watch(page);
  await page.goto('/');
  await enter(page, seen, name);
  return { page, seen };
}

test('a party goes from town to the Outlands together', async ({ browser }, info) => {
  // Two games drawn at once without a graphics card. A slow CI machine needs over 30 s for that.
  test.slow();
  const ann = await play(browser, 'Ann', 'archer');
  const bob = await play(browser, 'Bob', 'mage');
  await expect.poll(() => ann.seen.players.length).toBe(2);

  await ann.page.keyboard.press('KeyP');
  const window = ann.page.getByRole('dialog', { name: 'Party' });
  await expect(window.getByText('You are not in a party.')).toBeVisible();
  await window.getByRole('button', { name: 'Invite Bob' }).click();
  await expect(window.getByRole('button', { name: 'Invited Bob' })).toBeDisabled();
  await ann.page.screenshot({ path: info.outputPath('window.png') });

  await expect(bob.page.getByText('Ann invites you to a party.')).toBeVisible();
  await bob.page.screenshot({ path: info.outputPath('invitation.png') });
  await bob.page.getByRole('button', { name: 'Join Ann' }).click();
  await expect(bob.page.getByText('Ann invites you to a party.')).toBeHidden();
  await expect(window.getByText('Bob', { exact: true })).toBeVisible();
  await expect(window.getByText('Wellrim', { exact: true })).toBeVisible();
  // Closes this window without opening the settings.
  await ann.page.keyboard.press('Escape');
  await expect(ann.page.getByRole('dialog')).toHaveCount(0);

  for (const { page, seen } of [ann, bob]) {
    await page.keyboard.down('KeyW');
    await expect(page.getByText('G: Outlands')).toBeVisible();
    await page.keyboard.up('KeyW');
    await page.keyboard.press('KeyG');
    await expect.poll(() => seen.location).toBe(Location.outlands);
  }
  for (const { seen } of [ann, bob])
    await expect
      .poll(() => seen.players.map(({ id }) => id).sort())
      .toEqual([ann.seen.self, bob.seen.self].sort());
  await bob.page.keyboard.down('KeyA');
  await expect
    .poll(() => {
      const [a, b] = [ann.seen.self, bob.seen.self].map((id) =>
        ann.seen.players.find((player) => player.id === id),
      );
      return (a?.x ?? 0) - (b?.x ?? 0);
    })
    .toBeGreaterThan(3);
  await bob.page.keyboard.up('KeyA');
  await ann.page.screenshot({ path: info.outputPath('outlands.png') });

  await bob.page.getByRole('button', { name: 'Party' }).click();
  await bob.page.getByRole('button', { name: 'Leave party' }).click();
  await expect(bob.page.getByText('You are not in a party.')).toBeVisible();
  await expect(bob.page.getByText('You can invite players in Wellrim.')).toBeVisible();
  for (const { page } of [ann, bob]) await page.context().close();
});
