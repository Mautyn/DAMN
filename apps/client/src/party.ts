import { Location, LOCATION_NAMES, PARTY_CAPACITY, type NamedPlayer } from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { createButton, el } from './ui/components.js';

/** What the player asks the server for. */
interface Actions {
  invite: (player: number) => void;
  answer: (player: number, accepts: boolean) => void;
  leave: () => void;
}

type PartyMessage = Extract<WorldMessage, { t: 'party' }>;
const ALONE: PartyMessage = { t: 'party', members: [], invitations: [], invited: [] };

/** The window for gathering a party, the button that opens it, and invitations from others. */
export function createParty(actions: Actions) {
  let self = 0;
  let location: Location = Location.town;
  let players: NamedPlayer[] = [];
  let party = ALONE;
  /** What is shown, because the server repeats itself and new buttons would lose their clicks. */
  let shown = '';

  const invitations = el('div', 'invitations');
  invitations.ariaLive = 'polite';
  const members = el('div', 'people');
  const others = el('div', 'people');
  const leave = createButton('Leave party', actions.leave);
  const close = createButton('Done', () => dialog.close(), 'primary');
  const dialog = el(
    'dialog',
    'window party',
    el('h2', 'title caps', 'Party'),
    members,
    leave,
    el('h3', 'caps muted', 'Players here'),
    others,
    close,
  );
  dialog.ariaLabel = 'Party';
  // On the whole window, because focus is lost when the button that has it is replaced. Before
  // everyone else, or the same key press would also open the settings.
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.code !== 'Escape' || !dialog.open) return;
      event.preventDefault();
      dialog.close();
    },
    { capture: true },
  );
  // Otherwise a game key such as space would press the button that opened the window.
  dialog.addEventListener('close', () => (document.activeElement as HTMLElement | null)?.blur());

  /** Opens or closes the window, once the player is in the world. */
  const toggle = () => {
    if (dialog.open) dialog.close();
    else if (!opener.hidden) dialog.showModal();
  };
  const opener = createButton('Party', toggle);
  opener.id = 'party';
  opener.hidden = true;

  function createInvitation({ id, name }: NamedPlayer) {
    const answer = (text: string, accepts: boolean, className = '') => {
      const button = createButton(text, () => actions.answer(id, accepts), className);
      button.ariaLabel = `${text} ${name}`;
      return button;
    };
    const buttons = el('footer', '', answer('Join', true, 'primary'), answer('Decline', false));
    return el('section', 'window', el('p', '', `${name} invites you to a party.`), buttons);
  }

  function createOther({ id, name }: NamedPlayer) {
    const isInvited = party.invited.includes(id);
    const button = createButton(isInvited ? 'Invited' : 'Invite', () => actions.invite(id));
    button.ariaLabel = `${button.textContent} ${name}`;
    button.disabled = isInvited || party.members.length + 1 >= PARTY_CAPACITY;
    return el('div', 'option', el('span', '', name), button);
  }

  function show() {
    // Members move all the time, but their positions are not shown here.
    const list = party.members.map(({ id, name, location: place }) => ({ id, name, place }));
    const { invitations: from, invited } = party;
    const next = JSON.stringify([self, location, players, list, from, invited]);
    if (next === shown) return;
    shown = next;

    // One at a time, so that many cannot cover the screen.
    invitations.replaceChildren(...from.slice(0, 1).map(createInvitation));
    members.replaceChildren(
      ...(list.length === 0 ? [el('p', 'muted', 'You are not in a party.')] : []),
      ...list.map(({ name, place }) =>
        el('div', 'option', el('span', '', name), el('span', 'muted', LOCATION_NAMES[place])),
      ),
    );
    leave.hidden = list.length === 0;

    const inParty = new Set(list.map(({ id }) => id));
    const free = players.filter(({ id }) => id !== self && !inParty.has(id));
    const note =
      location !== Location.town
        ? `You can invite players in ${LOCATION_NAMES[Location.town]}.`
        : free.length === 0
          ? 'Nobody to invite.'
          : null;
    others.replaceChildren(...(note ? [el('p', 'muted', note)] : free.map(createOther)));
  }

  return {
    invitations,
    opener,
    dialog,
    /** While it is open the character neither walks nor shoots. */
    isOpen: () => dialog.open,
    toggle,
    receive(message: WorldMessage) {
      if (message.t === 'entered') {
        ({ self, location } = message);
        opener.hidden = false;
      } else if (message.t === 'players') ({ players } = message);
      else if (message.t === 'party') party = message;
      else return;
      show();
    },
  };
}
