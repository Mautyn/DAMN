import { Kind, MAX_LUCK, MONSTERS, type MonsterKind } from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { countItems } from './descent.js';
import { createButton, el } from './ui/components.js';
import { formatLuck, formatPoints } from './ui/format.js';

/** Hides that 62.999… is 63 for a computer. */
const ROUNDING = 1e-9;

type DiedMessage = Extract<WorldMessage, { t: 'died' }>;

/** The name of a boss, or for others the name of the sprite as words: "Great ghoul". */
export function monsterName(kind: MonsterKind) {
  const sprite = Object.entries(Kind).find(([, value]) => value === kind)?.[0] ?? '';
  const words = sprite.replaceAll('-', ' ');
  return MONSTERS[kind].name ?? words.charAt(0).toUpperCase() + words.slice(1);
}

/** The value left and the change, for whatever was lost. Players see only whole points. */
export function describeLosses({ lost, left }: Pick<DiedMessage, 'lost' | 'left'>) {
  const points = Math.floor(left.points);
  const lostPoints = Math.floor(left.points + lost.points + ROUNDING) - points;
  return [
    ...(lostPoints > 0
      ? [{ label: 'Points', left: formatPoints(points), lost: `-${formatPoints(lostPoints)}` }]
      : []),
    ...(lost.luck > 0
      ? [{ label: 'Luck', left: formatLuck(left.luck), lost: `-${formatLuck(lost.luck)}` }]
      : []),
  ];
}

/** Tells the player that the killer waits for revenge, and what for. */
export function describeNemesis({ name, kills }: NonNullable<DiedMessage['nemesis']>) {
  return kills === 1
    ? `It is ${name} now and wears a crown. Take revenge in the Outlands to get back what you lost.`
    : `${name} has killed you ${kills} times and gets stronger. Revenge gives back all that it took.`;
}

/** Says who killed the player and what that cost. The character is already safe in town. */
export function createDeathScreen() {
  const cause = el('p');
  const grudge = el('p');
  const losses = el('dl');
  /** What the bosses of the levels below the Blacklands had left. */
  const reward = el('p', 'worse');
  let held = 0;
  const note = el('p', 'muted');
  const close = createButton('Continue', () => dialog.close(), 'primary');
  const dialog = el(
    'dialog',
    'window death',
    el('h2', 'heading error', 'You died'),
    cause,
    grudge,
    losses,
    reward,
    el('p', '', 'You keep your level and items.'),
    note,
    close,
  );
  dialog.ariaLabel = 'You died';
  dialog.tabIndex = -1;
  // Before everyone else, or the same key press would also open the settings.
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.code !== 'Escape' || !dialog.open) return;
      event.preventDefault();
      dialog.close();
    },
    { capture: true },
  );
  // Otherwise a game key such as space would press what had the focus before.
  dialog.addEventListener('close', () => (document.activeElement as HTMLElement | null)?.blur());

  return {
    dialog,
    /** While it is open the character neither walks nor shoots. */
    isOpen: () => dialog.open,
    receive(message: WorldMessage) {
      if (message.t === 'entered') held = 0;
      if (message.t === 'descent') held = message.reward.length;
      if (message.t !== 'died') return;
      const { killer, left, nemesis } = message;
      reward.textContent = `The well keeps half of your reward: ${countItems(Math.ceil(held / 2))}`;
      reward.hidden = held === 0;
      cause.textContent = killer
        ? `Killed by: ${monsterName(killer.kind)}, level ${killer.level}`
        : 'Drowned in deep water';
      grudge.textContent = nemesis && describeNemesis(nemesis);
      grudge.hidden = !nemesis;
      const rows = describeLosses(message);
      losses.replaceChildren(
        ...rows.flatMap((row) => [
          el('dt', '', row.label),
          el('dd', '', row.left),
          el('dd', 'worse', row.lost),
        ]),
      );
      losses.hidden = rows.length === 0;
      note.textContent = 'Defeating a boss restores luck.';
      note.hidden = left.luck >= MAX_LUCK;
      if (!dialog.open) dialog.showModal();
      // Not the button, or a game key held at the moment of death would press it.
      dialog.focus();
    },
  };
}
