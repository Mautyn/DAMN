import { fileURLToPath } from 'node:url';
import { MAX_LEVEL } from '@damn/shared';
import type { Page } from '@playwright/test';
import { HEADER, percentile, spread } from './numbers.js';
import { openBrowser, type Frames } from './page.js';
import { sendBots, startServer } from './run.js';

/**
 * Measures the client among many players, and the demo, where the server shares the page with it.
 * Needs `pnpm build`. Without a graphics card the browser draws with the processor, so only the
 * work of the page says something about the computers of players, and not the time between frames.
 */

const SECONDS = 12;
/** How many times slower than this machine the processor pretends to be. */
const SLOWDOWNS = [1, 2, 4];
const DEMO = 'http://localhost/';
const DEMO_FILES = fileURLToPath(new URL('../../../apps/demo/dist/', import.meta.url));

function describe(name: string, frames: Frames) {
  const { work, intervals, timers, draws, busy, heap } = frames;
  return `
## ${name}

${HEADER}
| Work for one frame | ${spread(work)} |
| From frame to frame | ${spread(intervals)} |
| Timers, in the demo also the server | ${spread(timers)} |

- Frames: ${work.length}, each with at most ${percentile(draws, 1)} draw calls. Scripts ran for ${Math.round(100 * busy)}% of the time and used ${Math.round(heap / 2 ** 20)} MB.`;
}

/** Walks in a square while shooting. */
function playInCircles() {
  const keys = ['KeyW', 'KeyD', 'KeyS', 'KeyA'];
  let turn = 0;
  return async (page: Page) => {
    const key = keys[turn++ % keys.length] as string;
    await page.keyboard.down(key);
    await page.mouse.move(400 + 80 * (turn % 4), 250);
    await page.waitForTimeout(500);
    await page.keyboard.up(key);
  };
}

/** From the starting point in the town, through the Great Well. */
async function enterOutlands(page: Page) {
  await page.waitForTimeout(1000);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(800);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(1500);
}

async function measureAll(
  name: string,
  { page, measure }: Awaited<ReturnType<typeof openBrowser>>,
) {
  await page.mouse.move(560, 250);
  await page.mouse.down();
  for (const slowdown of SLOWDOWNS)
    console.log(
      describe(
        slowdown === 1 ? name : `${name}, processor ${slowdown} times slower`,
        await measure(SECONDS, slowdown, playInCircles()),
      ),
    );
}

/** One browser among 59 bots that never stop fighting, with the projectiles of all of them. */
export async function measureCrowd() {
  const server = await startServer({ players: 60, together: true });
  const browser = await openBrowser();
  const { page, context } = browser;
  const url = `http://localhost:${server.port}/`;
  const cookie = server.players.pop()?.cookie ?? '';
  const [name = '', value = ''] = cookie.split('=');
  await context.addCookies([{ name, value, url: url.replace('http', 'https'), secure: true }]);
  await page.goto(url);
  await page.getByRole('button', { name: /^Play/ }).click();
  await enterOutlands(page);
  const bots = await sendBots(server, { outlands: 59, dungeon: 0, town: 0 });
  await measureAll('Browser among 60 players', browser);
  await browser.close();
  for (const bot of bots) bot.close();
  await server.stop();
}

/** Raises the only character of the demo to the highest level in its save. */
function raise(level: number) {
  return new Promise<void>((resolve, reject) => {
    const opening = indexedDB.open('damn-demo');
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const saves = opening.result.transaction('saves', 'readwrite').objectStore('saves');
      const reading = saves.get(0);
      reading.onsuccess = () => {
        const save = reading.result as { tables: { name: string; rows: string }[] };
        for (const table of save.tables)
          if (table.name === 'characters')
            table.rows = table.rows.replace(/"level":\s*1\b/, `"level":${level}`);
        saves.put(save, 0).onsuccess = () => {
          opening.result.close();
          resolve();
        };
      };
    };
  });
}

/** One player in the demo, alone in the Outlands. */
export async function measureDemo() {
  const browser = await openBrowser();
  const { page } = browser;
  await page.route(`${DEMO}**`, (route) => {
    const { pathname } = new URL(route.request().url());
    return route.fulfill({ path: DEMO_FILES + (pathname === '/' ? 'index.html' : pathname) });
  });
  await page.goto(DEMO);
  await page.getByRole('button', { name: 'Create a character in slot 1' }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Hero');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.getByRole('button', { name: 'Play Hero' }).waitFor();
  await page.evaluate(raise, MAX_LEVEL);
  await page.reload();
  await page.getByRole('button', { name: 'Play Hero' }).click();
  await enterOutlands(page);
  await measureAll('Demo in the Outlands', browser);
  await browser.close();
}
