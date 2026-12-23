import { OVERFLOW_WAVES, OverflowStage } from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { el } from './ui/components.js';

const SHOWN_MS = 4000;

/** What the player reads when a well reaches this stage. */
export function noticeOf(stage: OverflowStage) {
  switch (stage) {
    case OverflowStage.rumble:
      return 'The ground trembles. A well is about to overflow!';
    case OverflowStage.boss:
      return 'The Studnik climbs out of his well!';
    case OverflowStage.chest:
      return 'The well gives its chest back';
    default:
      return `The well overflows: wave ${stage} of ${OVERFLOW_WAVES}`;
  }
}

/** Tells the player what happens at a well that overflows nearby. */
export function createOverflowNotice() {
  const root = el('p', 'notice');
  root.id = 'overflow';
  root.hidden = true;
  root.ariaLive = 'polite';
  let timer = 0;

  return {
    root,
    receive(message: WorldMessage) {
      if (message.t === 'entered') root.hidden = true;
      if (message.t !== 'overflow' || !message.well) return;
      root.textContent = noticeOf(message.well.stage);
      root.hidden = false;
      clearTimeout(timer);
      timer = window.setTimeout(() => (root.hidden = true), SHOWN_MS);
    },
  };
}
