import {
  coinsAt,
  isQuestDone,
  POTION_KINDS,
  POTIONS,
  QUEST_REWARDS,
  questOf,
  untilNextQuests,
  type Quest,
  type QuestState,
} from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { createBar, createButton, createIcon, el } from './ui/components.js';

/** How often the time left is counted again. */
const REFRESH_MS = 10_000;
/** How long the news about a finished mission stays on the screen. */
const NOTICE_MS = 6000;

/** Such as `5 h 12 min`. */
export function formatTimeLeft(ms: number) {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

/** The window with the daily missions, and a short notice when one is finished. */
export function createQuests(claim: (index: number) => void) {
  let quests: readonly QuestState[] = [];
  let timer: ReturnType<typeof setInterval> | undefined;
  let hiding: ReturnType<typeof setTimeout> | undefined;
  /** Whether `quests` is what the server said, and not the empty list from before that. */
  let isKnown = false;
  let level = 1;

  const notice = el('p', 'quest-notice');
  notice.role = 'status';
  notice.hidden = true;
  const list = el('div', 'list');
  const timeLeft = el('p', 'muted');
  const close = createButton('Done', () => dialog.close(), 'primary');
  const dialog = el(
    'dialog',
    'window quests',
    el('h2', 'title caps', 'Daily missions'),
    el('p', 'muted', 'The reeve would go himself, but his knee hurts.'),
    list,
    timeLeft,
    close,
  );
  dialog.ariaLabel = 'Daily missions';

  function createReward({ grade }: Quest) {
    const reward = QUEST_REWARDS[grade];
    const potions = POTION_KINDS.flatMap((kind) => {
      const count = reward[kind === 'health' ? 'healthPotions' : 'manaPotions'];
      if (count === 0) return [];
      const icon = createIcon(`ui/potions/${kind}`);
      icon.role = 'img';
      icon.ariaLabel = POTIONS[kind].name;
      return [el('span', 'row', `${count}`, icon)];
    });
    const xp = el('span', '', `${Math.round(reward.xp * 100)}% XP`);
    xp.title = 'Of what the next level takes';
    const icon = createIcon('ui/groat/idle');
    icon.role = 'img';
    icon.ariaLabel = 'Groats';
    const coins = el('span', 'row', `${coinsAt(level, reward.coins)}`, icon);
    return el('div', 'reward', xp, coins, ...potions);
  }

  function createRow(state: QuestState, index: number) {
    const quest = questOf(state.id);
    if (!quest) return [];
    const { name, target, amount, grade } = quest;
    const progress = createBar('xp', name);
    progress.set(state.count, amount);
    const button = createButton(state.claimed ? 'Collected' : 'Collect', () => claim(index));
    button.disabled = state.claimed || !isQuestDone(state);
    const row = el(
      'section',
      state.claimed ? 'faint' : '',
      el('h3', '', `${name} `, el('span', 'muted', `· ${grade}`)),
      createReward(quest),
      el('p', '', `${state.count}/${amount} ${target}`),
      button,
      progress.root,
    );
    row.ariaLabel = name;
    return [row];
  }

  function show() {
    list.replaceChildren(...quests.flatMap(createRow));
    timeLeft.textContent = `New ones in ${formatTimeLeft(untilNextQuests(new Date()))}`;
  }

  function announce({ id }: QuestState) {
    notice.textContent = `Mission done: ${questOf(id)?.name}. The reeve in the Moot Hall pays.`;
    notice.hidden = false;
    clearTimeout(hiding);
    hiding = setTimeout(() => (notice.hidden = true), NOTICE_MS);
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

  return {
    dialog,
    notice,
    /** While it is open the character neither walks nor shoots. */
    isOpen: () => dialog.open,
    open() {
      if (dialog.open) return;
      show();
      dialog.showModal();
      timer = setInterval(show, REFRESH_MS);
    },
    receive(message: WorldMessage) {
      if (message.t === 'snapshot') level = message.level;
      if (message.t !== 'quests') return;
      const wasDone = new Set(quests.filter(isQuestDone).map(({ id }) => id));
      const finished = message.quests.find((state) => isQuestDone(state) && !wasDone.has(state.id));
      if (isKnown && finished) announce(finished);
      quests = message.quests;
      isKnown = true;
      if (dialog.open) show();
    },
  };
}
