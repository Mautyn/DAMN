import { Location, type Nemesis } from '@damn/shared';
import type { EffectName } from './audio/effects.js';
import type { WorldMessage } from './connection.js';
import { el } from './ui/components.js';
import { formatLuck, formatPoints } from './ui/format.js';

const SHOWN_MS = 6000;

/** What the player hears about after revenge. */
export function describeRevenge({ name, stake: { points, luck } }: Nemesis) {
  const back = [
    ...(points >= 1 ? [`${formatPoints(points)} points`] : []),
    ...(luck > 0 ? [`${formatLuck(luck)} luck`] : []),
  ];
  return `Revenge! ${name} is dead.${back.length > 0 ? ` You take back ${back.join(' and ')}.` : ''}`;
}

/** Reminds the player of the nemesis on coming to the Outlands, and celebrates revenge. */
export function createNemesisNotice(play: (name: EffectName) => void) {
  const root = el('p', 'notice');
  root.id = 'nemesis';
  root.hidden = true;
  root.ariaLive = 'polite';
  let own: Nemesis | null = null;
  let location: Location | null = null;
  let timer = 0;

  function say(text: string) {
    root.textContent = text;
    root.hidden = false;
    clearTimeout(timer);
    timer = window.setTimeout(() => (root.hidden = true), SHOWN_MS);
  }
  const remind = () => {
    if (own && location === Location.outlands)
      say(`${own.name} waits for you. Follow the crown on the minimap.`);
  };

  return {
    root,
    receive(message: WorldMessage) {
      if (message.t === 'entered') {
        location = message.location;
        root.hidden = true;
        remind();
      }
      if (message.t !== 'nemesis') return;
      const before = own;
      own = message.own;
      if (before && !own) {
        say(describeRevenge(before));
        play('levelUp');
      } else if (own && own.name !== before?.name) remind();
    },
  };
}
