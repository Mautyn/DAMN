import { secretOf, Tile, TileMap, type Secret } from '@damn/shared';
import type { EffectName } from './audio/effects.js';
import type { WorldMessage } from './connection.js';
import { el } from './ui/components.js';

const SHOWN_MS = 5000;
const OPENED = 'Somewhere a wall falls down';

/**
 * Tells everyone in a dungeon, wherever they are, that somebody is on the way to its secret. The
 * server only changes the tiles, see `Secret`.
 */
export function createSecrets(play: (name: EffectName) => void) {
  const root = el('p', 'notice');
  root.id = 'secrets';
  root.hidden = true;
  root.ariaLive = 'polite';
  let secret: Secret | undefined;
  let map = new TileMap(0, 0);
  let isShut = false;
  let timer = 0;

  function say(text: string) {
    root.textContent = text;
    root.hidden = false;
    clearTimeout(timer);
    timer = window.setTimeout(() => (root.hidden = true), SHOWN_MS);
  }

  return {
    root,
    /** Call it after the scene, which changes the tiles of the map that they share. */
    receive(message: WorldMessage) {
      if (message.t === 'entered') {
        secret = secretOf(message.location);
        map = new TileMap(message.width, message.height, message.tiles);
        isShut = map.tiles.includes(Tile.crackedWall);
        root.hidden = true;
      }
      if (message.t !== 'tiles' || !secret || !isShut) return;
      const { condition } = secret;
      if (!map.tiles.includes(Tile.crackedWall)) {
        isShut = false;
        say(OPENED);
        play('explosion');
      } else if (
        condition.by === 'touch' &&
        message.tiles.some(({ tile }) => tile === condition.touched)
      ) {
        const done = map.tiles.filter((tile) => tile === condition.touched).length;
        say(`${condition.progress}: ${done} of ${condition.count}`);
        play('item');
      }
    },
  };
}
