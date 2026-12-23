import { expect, test } from '@playwright/test';
import { CLASSES, type Character } from '../packages/shared/src/character.js';
import { CLASS_ITEMS, toTicks } from '../packages/shared/src/classItem.js';
import type { EntityState } from '../packages/shared/src/protocol.js';
import { statsOf } from '../packages/shared/src/stats.js';
import { WEAPONS } from '../packages/shared/src/weapon.js';
import { signIn } from './account.js';
import { enter, PLAYER, watch } from './game.js';

/** The server whose players enter the Outlands. */
test.use({ baseURL: 'http://localhost:3102' });

// A character left in a fight stays in the world for a while, and the next test would find the
// place without the monsters that were killed there. A deleted one is gone at once.
test.afterEach(async ({ page }) => {
  const response = await page.request.get('/api/characters');
  const { characters } = (await response.json()) as { characters: Character[] };
  for (const { id, name } of characters)
    await page.request.post('/api/characters/delete', { data: { id, name } });
});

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
    const { name: item, cooldown, mana: cost } = CLASS_ITEMS[classId];
    // It comes in a message of its own, right after the effect.
    await expect.poll(() => seen.cooldown, { intervals: [20] }).toBe(toTicks(cooldown));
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

    // A monster that loses a hidden player walks home, maybe out of sight. The player follows it to
    // where it was last seen, or fights another one that is in sight.
    let target = nearest() as EntityState;
    /** Presses or releases a key. */
    const walk = async (key: string, wanted: boolean) =>
      wanted ? page.keyboard.down(key) : page.keyboard.up(key);
    const stop = async () => {
      for (const key of ['KeyD', 'KeyA', 'KeyS', 'KeyW']) await walk(key, false);
    };
    let photographed = false;
    /** When the player last hurt its target or got closer to it. */
    let progress = { health: target.health, away: distance(target), at: Date.now() };
    await page.mouse.down();
    await expect
      .poll(
        async () => {
          target = seen.monsters.find(({ id }) => id === target.id) ?? nearest() ?? target;
          const x = target.x - me().x;
          const y = target.y - me().y;
          await aimAt(target);
          const away = distance(target);
          if (target.health !== progress.health || away < progress.away - 0.5)
            progress = { health: target.health, away, at: Date.now() };
          // Something may stand in the way when nothing helps: every other second the player walks
          // around the monster.
          const aside = Math.floor((Date.now() - progress.at) / 1000) % 2 === 1;
          const far = away > WEAPONS[classId].range - 0.5;
          const [right, down] = aside ? [-y, x] : far ? [x, y] : [0, 0];
          await walk('KeyD', right > 0.5);
          await walk('KeyA', right < -0.5);
          await walk('KeyS', down > 0.5);
          await walk('KeyW', down < -0.5);
          // Only as far as it takes on a road, about 10 tiles per second. A slow machine would
          // otherwise steer the player past the monster again and again.
          if (away < 7) {
            await page.waitForTimeout(aside ? 100 : Math.max(0, away - 1) * 100);
            await stop();
          }
          if (target.health < 1 && !photographed) {
            photographed = true;
            await page.screenshot({ path: info.outputPath(`${classId}.png`) });
          }
          return seen.xp;
        },
        // A wounded monster that keeps its distance has to be chased, which takes long on a slow machine.
        { intervals: [50], timeout: 45_000 },
      )
      .toBeGreaterThan(0);
    // With the XP above the character.
    await page.screenshot({ path: info.outputPath(`${classId}-xp.png`) });
    await page.mouse.up();
    await stop();
    expect(seen.shots).toBeGreaterThan(0);
    await expect(page.locator('#vitals').getByText('Lv 1', { exact: true })).toBeVisible();
    const experience = page.getByRole('progressbar', { name: 'Experience' });
    // Shots in the air may still kill another monster, so both numbers are read each time.
    await expect
      .poll(async () => Number(await experience.getAttribute('aria-valuenow')) - seen.xp)
      .toBe(0);
    const { hp } = statsOf(classId, 1);
    await expect(page.getByRole('progressbar', { name: 'Health' })).toHaveText(
      new RegExp(`^\\d+/${hp}$`),
    );
  });
