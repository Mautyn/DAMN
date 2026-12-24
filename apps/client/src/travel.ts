import { TELEPORT_TICKS } from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { createBar, el } from './ui/components.js';

/** Says what the player can do here, such as go through a well, and how far a teleport has charged. */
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
    /** An empty text hides it. */
    setPrompt(text: string) {
      if (text === shown) return;
      shown = text;
      prompt.textContent = text;
      prompt.hidden = text === '';
    },
    receive(message: WorldMessage) {
      if (message.t === 'entered') charge.root.hidden = true;
      if (message.t !== 'snapshot') return;
      charge.root.hidden = message.teleport === 0;
      charge.root.ariaLabel = message.follows ? 'Teleport to a player' : 'Teleport to town';
      if (message.teleport) charge.set(TELEPORT_TICKS - message.teleport, TELEPORT_TICKS);
    },
  };
}
