import {
  carriableOf,
  CURSES,
  healingUnder,
  isDungeon,
  LOCATION_NAMES,
  type DescentState,
  type Location,
} from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { slotContent } from './itemInfo.js';
import { createIcon, el } from './ui/components.js';

export const countItems = (count: number) => (count === 1 ? '1 item' : `${count} items`);

/**
 * What the key for interacting says at a well in a dungeon that has levels below it, or null where
 * its name is enough.
 */
export function describeWell(
  state: DescentState | null,
  { to, id }: { to: Location; id?: number },
): string | null {
  if (!state) return null;
  const { isCleared, ways, reward } = state;
  if (isDungeon(to)) {
    const curse = ways.find(({ portal }) => portal === id)?.curse;
    return curse
      ? `Go deeper: Curse of ${CURSES[curse].name}\n${CURSES[curse].text}`
      : `Go deeper: ${LOCATION_NAMES[to]}`;
  }
  if (reward.length === 0) return null;
  return isCleared
    ? `Leave with your reward: ${countItems(reward.length)}`
    : 'Leave with half of your reward';
}

/**
 * How deep the player is below the Blacklands: the curses at work and the reward so far, in the
 * corner of the screen. What waits farther down is said at each well.
 */
export function createDescent() {
  const root = el('section', 'window descent');
  root.ariaLabel = 'Curses and reward';
  root.hidden = true;
  let state: DescentState | null = null;

  function show({ depth, curses, isCleared, reward }: DescentState) {
    const icons = reward.flatMap((id) => {
      const item = carriableOf(id);
      return item ? [createIcon(slotContent(item).icon)] : [];
    });
    root.replaceChildren(
      ...(depth > 0 ? [el('h2', 'title', `Depth ${depth}`)] : []),
      ...(curses.length > 0
        ? [
            el('p', 'worse', `Curses: ${curses.map((id) => CURSES[id].name).join(', ')}`),
            el('p', 'muted', `Healing: ${Math.round(100 * healingUnder(curses))}%`),
          ]
        : []),
      ...(reward.length > 0 ? [el('h3', '', 'Your reward'), el('div', 'reward', ...icons)] : []),
      ...(isCleared
        ? [el('p', 'muted', 'Leave with it, or go deeper for more. Death takes half.')]
        : []),
    );
    root.hidden = root.childElementCount === 0;
  }

  return {
    root,
    describe: (well: { to: Location; id?: number }) => describeWell(state, well),
    receive(message: WorldMessage) {
      if (message.t === 'entered') {
        state = null;
        root.hidden = true;
      }
      if (message.t !== 'descent') return;
      state = message;
      show(message);
    },
  };
}
