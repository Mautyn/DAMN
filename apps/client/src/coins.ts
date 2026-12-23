import { isSafe } from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { createIcon, el } from './ui/components.js';
import { formatPoints } from './ui/format.js';

/** The coins of the account, in the corner of the screen. Only where nobody fights. */
export function createCoins() {
  const icon = createIcon('ui/groat/idle');
  icon.role = 'img';
  icon.ariaLabel = 'Groats';
  const amount = el('span');
  const root = el('p', 'coins', icon, amount);
  root.title = 'Groats';
  root.hidden = true;

  return {
    root,
    receive(message: WorldMessage) {
      if (message.t === 'entered') root.hidden = !isSafe(message.location);
      if (message.t === 'coins') amount.textContent = formatPoints(message.coins);
    },
  };
}
