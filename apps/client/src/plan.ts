import {
  PLAN_STATUSES,
  PROPOSAL_TEXT_MAX,
  PROPOSAL_TITLE_MAX,
  REACTIONS,
  type Plan,
  type PlanCard,
  type PlanStatus,
  type Reaction,
} from '@damn/shared';
import { createButton, createIcon, el } from './ui/components.js';

/** The page at /plan. It works without the game, which it only shares the login with. */

const COLUMN_NAMES: Record<PlanStatus, string> = {
  proposed: 'Proposed',
  queued: 'Queued',
  started: 'In progress',
  done: 'Done',
};
const REACTION_NAMES: Record<Reaction, string> = {
  like: 'Good idea',
  dislike: 'Bad idea',
  love: 'Love it',
};
/** The rest of a column waits behind a button. */
const SHOWN_AT_FIRST = 12;

const find = (selector: string) => {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Missing ${selector} element`);
  return element;
};
const status = find('#status');
const note = find('#note');
const board = find('#board');

const expanded = new Set<PlanStatus>();

/** Returns what went wrong, or null on success. */
async function post(path: string, body: object): Promise<string | null> {
  try {
    const response = await fetch(`/api/plan${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return response.ok ? null : ((await response.json()) as { error: string }).error;
  } catch {
    return 'Cannot reach the server. Try again later.';
  }
}

/** Sends a change and shows the board as it is afterwards, also when the change was refused. */
async function change(path: string, body: object) {
  const problem = await post(path, body);
  await refresh();
  if (problem) status.textContent = problem;
}

function createReactions({ id, title, reactions, reaction }: PlanCard, canReact: boolean) {
  const buttons = REACTIONS.map((name) => {
    const isMine = name === reaction;
    const button = createButton(
      '',
      () => void change('/react', { card: id, reaction: isMine ? null : name }),
      'reaction',
    );
    button.append(createIcon(`ui/reactions/${name}`), String(reactions[name]));
    button.dataset.focus = `${id} ${name}`;
    button.disabled = !canReact;
    button.ariaPressed = String(isMine);
    button.ariaLabel = `${REACTION_NAMES[name]}: ${reactions[name]}`;
    button.title = REACTION_NAMES[name];
    return button;
  });
  const group = el('div', 'reactions', ...buttons);
  group.role = 'group';
  group.ariaLabel = `Reactions to ${title}`;
  return group;
}

/** The buttons of an admin, and of the author of a proposal that nobody has accepted yet. */
function createControls({ id, status: column, isProposal, isOwn }: PlanCard, role: Plan['role']) {
  const isAdmin = role === 'admin';
  if (!isProposal || !(isAdmin || (isOwn && column === 'proposed'))) return [];
  const at = PLAN_STATUSES.indexOf(column);
  const targets = isAdmin ? [PLAN_STATUSES[at - 1], PLAN_STATUSES[at + 1]] : [];
  const moves = targets.flatMap((target, i) => {
    if (!target) return [];
    const button = createButton(
      i === 0 ? '<' : '>',
      () => void change('/move', { card: id, status: target }),
    );
    button.ariaLabel = button.title = `Move to ${COLUMN_NAMES[target]}`;
    return [button];
  });
  // A second click confirms, because a deleted proposal cannot be brought back.
  const remove = createButton(
    'Delete',
    () => {
      if (remove.textContent === 'Sure?') return void change('/delete', { card: id });
      remove.textContent = 'Sure?';
    },
    'link',
  );
  remove.addEventListener('blur', () => (remove.textContent = 'Delete'));
  return [el('footer', '', ...moves, remove)];
}

const createCard = (card: PlanCard, role: Plan['role']) =>
  el(
    'article',
    'window card',
    el('h3', '', card.title),
    ...(card.text ? [el('p', 'muted text', card.text)] : []),
    ...(card.by ? [el('p', 'faint', `Suggested by ${card.by}`)] : []),
    createReactions(card, role !== 'guest'),
    ...createControls(card, role),
  );

const score = ({ reactions: { like, love, dislike } }: PlanCard) => like + love - dislike;

function show({ role, cards }: Plan) {
  const columns = PLAN_STATUSES.map((column) => {
    const all = cards.filter((card) => card.status === column);
    // The most wanted first, and among equals those of players, or nobody would see a new one below
    // the team's. The other columns have an order of their own.
    if (column === 'proposed')
      all.sort((a, b) => score(b) - score(a) || Number(b.isProposal) - Number(a.isProposal));
    const isShort = expanded.has(column) || all.length <= SHOWN_AT_FIRST;
    const section = el(
      'section',
      '',
      el('h2', 'caps', COLUMN_NAMES[column], el('span', 'faint', ` ${all.length}`)),
      ...(isShort ? all : all.slice(0, SHOWN_AT_FIRST)).map((card) => createCard(card, role)),
      ...(all.length === 0 ? [el('p', 'faint', 'Nothing here yet.')] : []),
    );
    section.ariaLabel = COLUMN_NAMES[column];
    if (!isShort)
      section.append(
        createButton(`Show all ${all.length}`, () => {
          expanded.add(column);
          show({ role, cards });
        }),
      );
    return section;
  });

  // Everything is drawn again, so the keyboard focus has to be put back.
  const focused = (document.activeElement as HTMLElement | null)?.dataset.focus;
  board.replaceChildren(...columns);
  if (focused) board.querySelector<HTMLElement>(`[data-focus="${focused}"]`)?.focus();
  board.hidden = false;
  suggest.hidden = role === 'guest';
  // The demo has a note of its own.
  if (role === 'guest') note.textContent = 'Log in to the game to suggest and react.';
}

async function refresh() {
  try {
    const response = await fetch('/api/plan');
    if (!response.ok) throw new Error(`The server answered ${response.status}`);
    show((await response.json()) as Plan);
    status.textContent = '';
  } catch (error) {
    console.error(error);
    status.textContent = 'Cannot load the plan. Try again later.';
  }
}

function createProposalDialog() {
  const title = el('input');
  title.maxLength = PROPOSAL_TITLE_MAX;
  const text = el('textarea');
  text.maxLength = PROPOSAL_TEXT_MAX;
  text.rows = 6;
  const error = el('p', 'error');
  error.role = 'alert';
  const send = el('button', 'primary', 'Send');
  const form = el(
    'form',
    '',
    el('h2', 'title caps', 'Suggest a change'),
    el('label', 'field', el('span', '', 'Title'), title),
    el('label', 'field', el('span', '', 'Details'), text),
    error,
    el(
      'footer',
      '',
      createButton('Cancel', () => dialog.close()),
      send,
    ),
  );
  // The server explains what is wrong.
  form.noValidate = true;
  const dialog = el('dialog', 'window', form);
  dialog.ariaLabel = 'Suggest a change';
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    send.disabled = true;
    error.textContent = '';
    void post('', { title: title.value, text: text.value }).then((problem) => {
      send.disabled = false;
      if (problem) {
        error.textContent = problem;
        return;
      }
      form.reset();
      dialog.close();
      expanded.add('proposed');
      void refresh();
    });
  });
  return dialog;
}

const dialog = createProposalDialog();
const suggest = createButton('Suggest a change', () => dialog.showModal(), 'primary');
suggest.hidden = true;
find('#actions').prepend(suggest);
document.body.append(dialog);
void refresh();
