import {
  carriableOf,
  classOf,
  ELIXIR_LIMITS,
  equipmentOf,
  equippedStats,
  MAX_LEVEL,
  xpToNext,
  type Carriable,
  type Character,
  type Equipment,
  type Elixirs,
  type Stats,
} from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { describeLimits, formatStat } from './itemInfo.js';
import { createIcon, el } from './ui/components.js';
import { formatLuck } from './ui/format.js';

/** The stats with their names, in the order of the window. */
const STATS: readonly [keyof Stats, string][] = [
  ['hp', 'Health'],
  ['mana', 'Mana'],
  ['attack', 'Attack'],
  ['defence', 'Defence'],
  ['speed', 'Speed'],
  ['dexterity', 'Dexterity'],
];

/**
 * The stats of the player's character with its equipment and elixirs, on the other side of the screen from the
 * panel. The game goes on behind it, so that items can be tried on while it is open.
 */
export function createCharacterWindow() {
  const root = el('section', 'window left-window character');
  root.ariaLabel = 'Character';
  root.hidden = true;
  let character: Character | null = null;
  let equipment: Equipment = {};
  let elixirs: Elixirs = {};
  let progress = { level: 1, xp: 0, luck: 0 };
  /** What is shown, because snapshots come 20 times per second and rarely change it. */
  let shown = '';

  function show() {
    if (root.hidden || !character) return;
    const { name, class: classId } = character;
    const { level, xp, luck } = progress;
    const stats = equippedStats(classId, level, equipment, elixirs);
    const limits = ELIXIR_LIMITS[classId];
    const values = STATS.map(([stat, label]) => ({
      label,
      value: formatStat(stat, stats[stat]),
      drunk: `${elixirs[stat] ?? 0}/${limits[stat]}`,
      title: `${describeLimits(classId, stat)}. Elixirs drunk: ${elixirs[stat] ?? 0} of ${limits[stat]}`,
    }));
    const rows = [
      ['Luck', formatLuck(luck)],
      ['XP', level < MAX_LEVEL ? `${xp}/${xpToNext(level)}` : 'Full'],
    ] as const;
    const next = [
      name,
      classId,
      level,
      ...values.flatMap(({ value, drunk }) => [value, drunk]),
      ...rows.flat(),
    ].join();
    if (next === shown) return;
    shown = next;
    root.replaceChildren(
      el('h2', 'title', name),
      createIcon(`characters/${classId}/idle-down`, 3),
      el('p', 'muted', `${classOf(classId).name} · Lv ${level}`),
      el(
        'dl',
        'stats caps',
        ...values.flatMap(({ label, value, drunk, title }) => {
          const row = [
            el('dt', 'muted', label),
            el('dd', '', value),
            el('dd', 'faint elixirs', drunk),
          ];
          for (const cell of row) cell.title = title;
          return row;
        }),
        ...rows.flatMap(([label, value]) => [el('dt', 'muted', label), el('dd', 'wide', value)]),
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
        const carried: (Carriable | undefined)[] = [];
        for (const { position, item } of message.items) carried[position] = carriableOf(item);
        equipment = equipmentOf(carried);
      } else if (message.t === 'elixirs') elixirs = message.elixirs;
      else return;
      show();
    },
  };
}
