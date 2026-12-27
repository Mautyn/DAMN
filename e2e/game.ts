import { expect, type Page } from '@playwright/test';
import {
  decodeClientMessage,
  decodeServerMessage,
  Kind,
  type EffectState,
  type EntityState,
} from '../packages/shared/src/protocol.js';

/** Where the player stands on a 1280 × 720 page: in the middle of what the panel leaves free. */
export const PLAYER = { x: 508, y: 360 };

/** Follows what the server tells this browser. Call it before opening the page. */
export function watch(page: Page) {
  const seen = {
    self: 0,
    players: [] as EntityState[],
    monsters: [] as EntityState[],
    location: NaN,
    /** Shots this browser asked for. */
    shots: 0,
    /** Projectiles of monsters. */
    threats: 0,
    xp: 0,
    /** Class items at work nearby right now. */
    effects: [] as EffectState[],
    /** Ticks until the class item works again, when it was last used. */
    cooldown: 0,
  };
  page.on('websocket', (ws) => {
    ws.on('framesent', ({ payload }) => {
      if (decodeClientMessage(payload as Buffer)?.t === 'shoot') seen.shots++;
    });
    ws.on('framereceived', ({ payload }) => {
      const message = decodeServerMessage(payload as Buffer);
      if (message.t === 'entered') {
        seen.self = message.self;
        seen.location = message.location;
      }
      if (message.t === 'fired' && message.shot.hostile) seen.threats++;
      if (message.t === 'effects') seen.effects = message.effects;
      if (message.t === 'status' && message.active > 0) seen.cooldown = message.cooldown;
      if (message.t !== 'snapshot') return;
      seen.xp = message.xp;
      seen.players = message.entities.filter(({ kind }) => kind === Kind.player);
      seen.monsters = message.entities.filter(({ kind }) => kind !== Kind.player);
    });
  });
  return seen;
}

/** Chooses a character by the fire, which shows its sheet. */
export const choose = (page: Page, character: string) =>
  page.getByRole('button', { name: `Choose ${character}` }).click();

/** Clicks Play and waits until the character is in the world. */
export async function enter(page: Page, seen: ReturnType<typeof watch>, character: string) {
  // After a reload the last snapshot of the previous game is still here.
  seen.players = [];
  await choose(page, character);
  await page.getByRole('button', { name: `Play ${character}` }).click();
  await expect.poll(() => seen.players.length).toBeGreaterThan(0);
  // The test hears of the world before a slow page does, which ignores the keys until then.
  await expect(page.locator('.side-panel')).toBeVisible();
}

/** Holds a key until the condition holds. On a slow page the player goes on for a while after that. */
export async function walk(page: Page, key: string, until: () => Promise<boolean> | boolean) {
  await page.keyboard.down(key);
  await expect.poll(until, { intervals: [20] }).toBe(true);
  await page.keyboard.up(key);
}

/**
 * Walks along one axis of the world until the player stands still within `near` tiles of a place. A
 * slow page lets go of a key late, even by several tiles, so whoever goes too far comes back. Its
 * shortest step can be longer than the place is wide. Whoever has passed the place a few times then
 * takes steps of other lengths, to get away from the two points that they go between.
 */
export async function walkTo(
  page: Page,
  seen: ReturnType<typeof watch>,
  axis: 'x' | 'y',
  target: number,
  near = 0.6,
) {
  const at = () => seen.players.find(({ id }) => id === seen.self)?.[axis] ?? NaN;
  const [back, forth] = axis === 'x' ? ['KeyA', 'KeyD'] : ['KeyW', 'KeyS'];
  let last = 0;
  let passes = 0;
  await expect(async () => {
    const before = at();
    await page.waitForTimeout(500);
    const now = at();
    expect(now).toBe(before);
    const away = target - now;
    // A bit less than it takes at about 6 tiles per second.
    if (Math.abs(away) > near) {
      if (away * last < 0) passes++;
      last = away;
      const delay = Math.abs(away) * 130 + (passes > 3 ? Math.random() * 400 : 0);
      await page.keyboard.press(away > 0 ? forth : back, { delay });
    }
    expect(Math.abs(away)).toBeLessThanOrEqual(near);
  }).toPass({ intervals: [100], timeout: 40_000 });
}
