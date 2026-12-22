import { expect, test } from '@playwright/test';
import { signInToPlay } from './account.js';

/** The Outlands have other music than the start page, unlike the town. */
test.use({ baseURL: 'http://localhost:3102' });

test('music starts only after the player does something', async ({ page }) => {
  await page.addInitScript(() => {
    const created: AudioContext[] = [];
    window.AudioContext = class extends AudioContext {
      constructor() {
        super();
        created.push(this);
      }
    };
    const looping: AudioBufferSourceNode[] = [];
    window.AudioBufferSourceNode = class extends AudioBufferSourceNode {
      constructor(context: BaseAudioContext, options?: AudioBufferSourceOptions) {
        super(context, options);
        if (this.loop) looping.push(this);
      }
    };
    Object.assign(window, {
      sound: () => ({ states: created.map(({ state }) => state), tracks: looping.length }),
    });
  });
  const sound = () =>
    page.evaluate(() =>
      (window as unknown as { sound: () => { states: string[]; tracks: number } }).sound(),
    );

  await signInToPlay(page.context());
  await page.goto('/');
  await expect(page.locator('#status')).toContainText('Online');
  expect(await sound()).toEqual({ states: [], tracks: 0 });

  // Nothing is there to click, but it is a click.
  await page.mouse.click(5, 5);
  await expect.poll(sound).toEqual({ states: ['running'], tracks: 1 });

  await page.getByRole('button', { name: 'Play Hero' }).click();
  await expect.poll(sound).toEqual({ states: ['running'], tracks: 2 });
});
