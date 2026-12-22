import { MAX_LEVEL, xpToNext } from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { createBar, el } from './ui/components.js';

/** The level, health and experience of the player. The full HUD will take their place. */
export function createVitals() {
  const level = el('strong', 'title');
  const hp = createBar('hp', 'Health');
  const xp = createBar('xp', 'Experience');
  const root = el('div', '', level, hp.root, xp.root);
  root.id = 'vitals';
  root.hidden = true;
  /** What is shown, because snapshots come 20 times per second and rarely change it. */
  let shown = '';

  return {
    root,
    receive(message: WorldMessage) {
      if (message.t !== 'snapshot') return;
      const next = [message.level, message.xp, message.hp, message.maxHp].join();
      if (next === shown) return;
      shown = next;
      root.hidden = false;
      level.textContent = `Lv ${message.level}`;
      hp.set(message.hp, message.maxHp);
      // Nothing is left to earn on the highest level, so the bar stays full.
      const needed = xpToNext(message.level);
      xp.set(message.level < MAX_LEVEL ? message.xp : needed, needed);
    },
  };
}
