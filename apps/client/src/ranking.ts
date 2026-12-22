import { classOf, type Ranking, type RankingEntry } from '@damn/shared';
import { createButton, el } from './ui/components.js';
import { formatPoints } from './ui/format.js';

/** How often an open board is read again. The server saves points twice a minute. */
const REFRESH_MS = 15_000;

/** The window with the ranking board. */
export function createRanking() {
  /** The character being played, or 0 before one is chosen. */
  let self = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const board = el('div', 'board');
  const own = el('p');
  const close = createButton('Done', () => dialog.close(), 'primary');
  const dialog = el(
    'dialog',
    'window ranking',
    el('h2', 'title caps', 'Ranking'),
    board,
    own,
    close,
  );
  dialog.ariaLabel = 'Ranking';

  const row = ({ rank, name, class: classId, level, points }: RankingEntry, isOwn: boolean) => {
    const cells = [rank, name, classOf(classId).name, level, formatPoints(points)];
    return el('tr', isOwn ? 'own' : '', ...cells.map((cell) => el('td', '', String(cell))));
  };

  function show({ top, own: mine }: Ranking) {
    // Before a character is chosen, all of the player's count.
    const isOwn = ({ id }: RankingEntry) =>
      self ? id === self : mine.some((character) => character.id === id);
    const headings = ['#', 'Name', 'Class', 'Lv', 'Points'].map((text) => el('th', '', text));
    board.replaceChildren(
      top.length === 0
        ? el('p', 'muted', 'Nobody has any points yet.')
        : el(
            'table',
            '',
            el('thead', '', el('tr', '', ...headings)),
            el('tbody', '', ...top.map((entry) => row(entry, isOwn(entry)))),
          ),
    );
    const me = mine.find(({ id }) => id === self);
    own.textContent = !me
      ? ''
      : me.points > 0
        ? `Your position: ${me.rank} · ${formatPoints(me.points)} points`
        : 'You have no points yet.';
  }

  async function refresh() {
    try {
      const response = await fetch('/api/ranking');
      if (!response.ok) throw new Error(`The server answered ${response.status}`);
      show((await response.json()) as Ranking);
    } catch (error) {
      console.error(error);
      board.replaceChildren(el('p', 'error', 'Cannot load the ranking. Try again later.'));
      own.textContent = '';
    }
  }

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
  dialog.addEventListener('close', () => {
    clearInterval(timer);
    // Otherwise a game key such as space would press the button that opened the window.
    (document.activeElement as HTMLElement | null)?.blur();
  });

  const toggle = () => {
    if (dialog.open) return dialog.close();
    board.replaceChildren(el('p', 'muted', 'Loading…'));
    own.textContent = '';
    dialog.showModal();
    void refresh();
    timer = setInterval(() => void refresh(), REFRESH_MS);
  };

  return {
    dialog,
    /** While it is open the character neither walks nor shoots. */
    isOpen: () => dialog.open,
    toggle,
    /** Tells which character is the player's own. */
    play(character: number) {
      self = character;
    },
  };
}
