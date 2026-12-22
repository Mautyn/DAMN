import { CLASS_ITEMS, TICKS_PER_SECOND, type ClassId } from '@damn/shared';
import type { AnimationName } from './atlas.js';
import type { WorldMessage } from './connection.js';
import { createSlot, el } from './ui/components.js';

const ICONS: Record<ClassId, AnimationName> = {
  warrior: 'ui/class-items/horn',
  welldigger: 'ui/class-items/lantern',
  archer: 'ui/class-items/quiver',
  shade: 'ui/class-items/cloak',
  mage: 'ui/class-items/tome',
  herbalist: 'ui/class-items/censer',
};

/** The class item with its key and cooldown. The full HUD will take its place. */
export function createItemSlot(keyName: () => string) {
  const slot = createSlot('Class item');
  // Only shows the item. The key uses it.
  slot.root.tabIndex = -1;
  const key = el('span', 'caps muted');
  const root = el('div', '', slot.root, key);
  root.id = 'class-item';
  root.hidden = true;
  /** When the effect ends and when the item works again, in milliseconds. */
  let ends = 0;
  let ready = 0;

  return {
    root,
    receive(message: WorldMessage) {
      const now = performance.now();
      if (message.t === 'entered') {
        ends = ready = 0;
        slot.set({
          name: CLASS_ITEMS[message.class].name,
          icon: ICONS[message.class],
          rarity: 'basic',
        });
        root.hidden = false;
      }
      if (message.t === 'status') {
        ends = now + (message.active / TICKS_PER_SECOND) * 1000;
        ready = ends + (message.cooldown / TICKS_PER_SECOND) * 1000;
      }
      // Snapshots come 20 times per second, so they also serve as a clock.
      root.classList.toggle('active', now < ends);
      slot.setCooldown(now < ends ? 0 : (ready - now) / 1000);
      key.textContent = keyName();
    },
  };
}
