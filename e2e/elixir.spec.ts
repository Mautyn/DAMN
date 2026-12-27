import { expect, test } from '@playwright/test';
import { ELIXIR_LIMITS, ELIXIRS } from '../packages/shared/src/elixir.js';
import {
  decodeClientMessage,
  decodeServerMessage,
  encodeServerMessage,
  type ServerMessage,
} from '../packages/shared/src/protocol.js';
import { signInToPlay } from './account.js';
import { enter, watch } from './game.js';

for (const [width, height] of [
  [1280, 720],
  [640, 400],
] as const)
  test(`an elixir is drunk from the backpack in ${width} × ${height}`, async ({ page }, info) => {
    // They drop far away, so this test plays the part of the server for them.
    const limit = ELIXIR_LIMITS.welldigger.defence;
    let drunk = limit - 1;
    const slots = [4, 5];
    await page.routeWebSocket('**/ws', (ws) => {
      const server = ws.connectToServer();
      const send = (message: ServerMessage) => ws.send(Buffer.from(encodeServerMessage(message)));
      const tell = (message: ServerMessage) => {
        if (message.t === 'elixirs') return send({ t: 'elixirs', elixirs: { defence: drunk } });
        if (message.t !== 'inventory') return;
        const elixirs = slots.map((position) => ({ position, item: ELIXIRS.defence.id }));
        send({ t: 'inventory', items: [...message.items, ...elixirs] });
      };
      server.onMessage((data) => {
        const message = decodeServerMessage(data as Buffer);
        if (message.t === 'inventory' || message.t === 'elixirs') return tell(message);
        ws.send(data);
      });
      ws.onMessage((data) => {
        if (decodeClientMessage(data as Buffer)?.t === 'drinkElixir') {
          drunk++;
          slots.shift();
          tell({ t: 'elixirs', elixirs: {} });
        }
        // The server finds nothing there and answers with the inventory.
        server.send(data);
      });
    });
    await page.setViewportSize({ width, height });
    const seen = watch(page);
    await signInToPlay(page.context());
    await page.goto('/');
    await enter(page, seen, 'Hero');

    await page.keyboard.press('KeyI');
    const character = page.getByRole('region', { name: 'Character' });
    await expect(character.getByText(`${limit - 1}/${limit}`)).toBeVisible();
    const elixir = page
      .getByRole('group', { name: 'Backpack' })
      .getByRole('button', { name: 'Elixir of Defence' });
    await elixir.first().hover();
    const item = page.getByRole('article');
    await expect(item.getByText('+1 defence forever')).toBeVisible();
    await page.screenshot({ path: info.outputPath('elixir.png') });
    const box = await item.boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height);
    // One click does nothing, so that nobody drinks it by accident.
    await expect(item.getByText('Double-click to drink')).toBeVisible();
    await elixir.first().click();
    await expect(elixir).toHaveCount(2);
    await elixir.first().dblclick();
    await expect(character.getByText(`${limit}/${limit}`)).toBeVisible();

    // The class has reached its limit, so the other one stays.
    await expect(elixir).toHaveCount(1);
    await elixir.hover();
    await expect(item.getByText('The Welldigger cannot drink more of these.')).toBeVisible();
    await expect(item.getByText('Double-click to drink')).toBeHidden();
    await page.screenshot({ path: info.outputPath('limit.png') });
  });
