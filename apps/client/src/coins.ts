import { isSafe } from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { createIcon, el } from './ui/components.js';
import { formatPoints } from './ui/format.js';

/** How long what has just been earned can be seen, and the counter where monsters are. */
const NEWS_MS = 3000;

/**
 * The coins of the account, in the corner of the screen: always where nobody fights, and elsewhere
 * for a moment after earning some.
 */
export function createCoins(onChange: () => void) {
  const icon = createIcon('ui/groat/idle');
  icon.role = 'img';
  icon.ariaLabel = 'Groats';
  const amount = el('span');
  const earned = el('span', 'earned');
  const root = el('p', 'coins', earned, icon, amount);
  root.title = 'Groats';
  root.hidden = earned.hidden = true;
  let isHome = false;
  /** Null before the server says it for the first time. */
  let coins: number | null = null;
  /** What has been earned while the news is on the screen. */
  let sum = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function endNews() {
    clearTimeout(timer);
    sum = 0;
    earned.hidden = true;
    root.hidden = !isHome;
  }

  return {
    root,
    receive(message: WorldMessage) {
      if (message.t === 'entered') {
        isHome = isSafe(message.location);
        endNews();
      }
      if (message.t !== 'coins') return;
      const change = message.coins - (coins ?? message.coins);
      coins = message.coins;
      amount.textContent = formatPoints(coins);
      if (change === 0) return;
      onChange();
      if (change < 0) return endNews();
      sum += change;
      earned.textContent = `+${formatPoints(sum)}`;
      root.hidden = earned.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(endNews, NEWS_MS);
    },
  };
}
