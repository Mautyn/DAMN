import {
  classOf,
  equipmentOf,
  equippedStats,
  ITEMS,
  MAX_LEVEL,
  xpToNext,
  type Character,
  type Equipment,
  type Item,
} from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { createIcon, el } from './ui/components.js';
import { formatLuck } from './ui/format.js';

/**
 * The stats of the player's character with its equipment, on the other side of the screen from the
 * panel. The game goes on behind it, so that items can be tried on while it is open.
 */
export function createCharacterWindow() {
  const root = el('section', 'window left-window character');
  root.ariaLabel = 'Character';
  root.hidden = true;
  let character: Character | null = null;
  let equipment: Equipment = {};
  let progress = { level: 1, xp: 0, luck: 0 };
  /** What is shown, because snapshots come 20 times per second and rarely change it. */
  let shown = '';

  function show() {
    if (root.hidden || !character) return;
    const { name, class: classId } = character;
    const { level, xp, luck } = progress;
    const stats = equippedStats(classId, level, equipment);
    const rows = [
      ['Health', String(stats.hp)],
      ['Mana', String(stats.mana)],
      ['Attack', String(Math.round(stats.attack))],
      ['Defence', String(Math.round(stats.defence))],
      ['Speed', stats.speed.toFixed(1)],
      ['Dexterity', String(Math.round(stats.dexterity))],
      ['Luck', formatLuck(luck)],
      ['XP', level < MAX_LEVEL ? `${xp}/${xpToNext(level)}` : 'Full'],
    ] as const;
    const next = [name, classId, level, ...rows.flat()].join();
    if (next === shown) return;
    shown = next;
    root.replaceChildren(
      el('h2', 'title', name),
      createIcon(`characters/${classId}/idle-down`, 3),
      el('p', 'muted', `${classOf(classId).name} · Lv ${level}`),
      el(
        'dl',
        'stats caps',
        ...rows.flatMap(([label, value]) => [el('dt', 'muted', label), el('dd', '', value)]),
      ),
    );
  }

  const close = () => {
    root.hidden = true;
  };
  // Before the settings window hears the key, which would open instead.
  window.addEventListener('keydown', (event) => {
    if (event.code !== 'Escape' || root.hidden || event.defaultPrevented) return;
    // An open dialog closes first.
    if (document.querySelector('dialog[open]')) return;
    event.preventDefault();
    close();
  });

  return {
    root,
    close,
    toggle() {
      root.hidden = !root.hidden;
      show();
    },
    /** Tells which character is the player's own. */
    play(chosen: Character) {
      character = chosen;
    },
    receive(message: WorldMessage) {
      if (message.t === 'snapshot') progress = message;
      else if (message.t === 'inventory') {
        const carried: (Item | undefined)[] = [];
        for (const { position, item } of message.items) carried[position] = ITEMS.get(item);
        equipment = equipmentOf(carried);
      } else return;
      show();
    },
  };
}
