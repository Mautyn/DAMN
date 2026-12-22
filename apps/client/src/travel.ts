import { LOCATION_NAMES, TELEPORT_TICKS, type Location } from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { nameOf } from './settingsWindow.js';
import { createBar, el } from './ui/components.js';

/** Says where the well next to the player leads and how far the teleport to town has charged. */
export function createTravel() {
  const prompt = el('p');
  prompt.ariaLive = 'polite';
  const charge = createBar('xp', 'Teleport to town');
  const root = el('div', '', charge.root, prompt);
  root.id = 'travel';
  charge.root.hidden = true;
  prompt.hidden = true;
  /** What is shown, because this is called on every frame. */
  let shown = '';

  return {
    root,
    /** `key` is the code of the key that goes through. */
    setPortal(to: Location | null, key: string) {
      const text = to === null ? '' : `${nameOf(key)}: ${LOCATION_NAMES[to]}`;
      if (text === shown) return;
      shown = text;
      prompt.textContent = text;
      prompt.hidden = text === '';
    },
    receive(message: WorldMessage) {
      if (message.t === 'entered') charge.root.hidden = true;
      if (message.t !== 'snapshot') return;
      charge.root.hidden = message.teleport === 0;
      if (message.teleport) charge.set(TELEPORT_TICKS - message.teleport, TELEPORT_TICKS);
    },
  };
}
