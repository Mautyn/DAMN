import { expect, test } from '@playwright/test';
import { CLASSES } from '../packages/shared/src/character.js';
import { CLASS_ITEMS, toTicks } from '../packages/shared/src/classItem.js';
import type { EntityState } from '../packages/shared/src/protocol.js';
import { statsOf } from '../packages/shared/src/stats.js';
import { WEAPONS } from '../packages/shared/src/weapon.js';
import { signIn } from './account.js';
import { enter, PLAYER, watch } from './game.js';

/** The server whose players enter the Outlands. */
test.use({ baseURL: 'http://localhost:3102' });

for (const { id: classId, name } of CLASSES)
  test(`a new ${name} fights a monster with the class item and gets experience`, async ({
    page,
    context,
  }, info) => {
    const seen = watch(page);
    await signIn(context);
    await page.goto('/');
    await page.getByRole('button', { name: 'Create a character in slot 1' }).click();
    await page.locator('label', { hasText: name }).click();
    await page.getByLabel('Name', { exact: true }).fill('Hero');
    await page.getByRole('button', { name: 'Create', exact: true }).click();
    await enter(page, seen, 'Hero');

    const me = () => seen.players.find(({ id }) => id === seen.self) ?? { x: NaN, y: NaN };
    expect(me()).toMatchObject({ class: classId });
    const distance = ({ x, y }: EntityState) => Math.hypot(x - me().x, y - me().y);
    const nearest = () => seen.monsters.toSorted((a, b) => distance(a) - distance(b))[0];

    // Towards the monsters in the corner, until one of them comes close.
    await page.keyboard.down('KeyD');
    await page.keyboard.down('KeyS');
    await expect
      .poll(() => distance(nearest() as EntityState), { intervals: [20] })
      .toBeLessThan(7);
    await page.keyboard.up('KeyD');
    await page.keyboard.up('KeyS');
    await expect.poll(() => seen.threats).toBeGreaterThan(0);

    // Aimed at the monster, for the items that work on a spot.
    const aimAt = async ({ x, y }: EntityState) =>
      // At this size of the window a tile is 48 pixels.
      page.mouse.move(PLAYER.x + (x - me().x) * 48, PLAYER.y + (y - me().y) * 48 - 24);
    await aimAt(nearest() as EntityState);
    await page.keyboard.press('Space', { delay: 100 });
    await expect.poll(() => seen.effects, { intervals: [20] }).toMatchObject([{ class: classId }]);
    const { name: item, duration, cooldown, mana: cost } = CLASS_ITEMS[classId];
    // It comes in a message of its own, right after the effect.
    await expect.poll(() => seen.cooldown, { intervals: [20] }).toBe(toTicks(duration + cooldown));
    await expect(page.getByRole('button', { name: item })).toBeVisible();
    // It costs mana, and a potion gives that back.
    const { mana: full } = statsOf(classId, 1);
    const mana = page.getByRole('progressbar', { name: 'Mana' });
    const left = async () => Number(await mana.getAttribute('aria-valuenow'));
    expect(await left()).toBeLessThan(full - cost / 2);
    await page.keyboard.press('KeyV');
    await expect(page.getByRole('button', { name: 'Mana Potion: 1' })).toBeVisible();
    await expect.poll(left).toBe(full);
    await page.waitForTimeout(150);
    await page.screenshot({ path: info.outputPath(`${classId}-item.png`) });

    const id = nearest()?.id;
    const target = () => seen.monsters.find((monster) => monster.id === id);
    /** Presses or releases a key. */
    const walk = async (key: string, wanted: boolean) =>
      wanted ? page.keyboard.down(key) : page.keyboard.up(key);
    let photographed = false;
    await page.mouse.down();
    // Dead monsters are gone.
    await expect
      .poll(
        async () => {
          const monster = target();
          if (!monster) return true;
          const x = monster.x - me().x;
          const y = monster.y - me().y;
          await aimAt(monster);
          const far = distance(monster) > WEAPONS[classId].range - 0.5;
          await walk('KeyD', far && x > 0.5);
          await walk('KeyA', far && x < -0.5);
          await walk('KeyS', far && y > 0.5);
          await walk('KeyW', far && y < -0.5);
          if (monster.health < 1 && !photographed) {
            photographed = true;
            await page.screenshot({ path: info.outputPath(`${classId}.png`) });
          }
          return false;
        },
        { intervals: [50], timeout: 15_000 },
      )
      .toBe(true);
    await page.mouse.up();
    expect(seen.shots).toBeGreaterThan(0);
    await expect.poll(() => seen.xp).toBeGreaterThan(0);
    await expect(page.getByText('Lv 1', { exact: true })).toBeVisible();
    const experience = page.getByRole('progressbar', { name: 'Experience' });
    await expect(experience).toHaveAttribute('aria-valuenow', String(seen.xp));
    const { hp } = statsOf(classId, 1);
    await expect(page.getByRole('progressbar', { name: 'Health' })).toHaveText(
      new RegExp(`^\\d+/${hp}$`),
    );
  });
