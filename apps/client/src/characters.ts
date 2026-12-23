import {
  BOSSES,
  CHARACTER_SLOTS,
  checkCharacterName,
  CLASS_ITEMS,
  CLASSES,
  classOf,
  equipmentOf,
  ITEM_KINDS,
  ITEMS,
  MAX_LEVEL,
  startingItems,
  xpToNext,
  type Character,
  type ClassId,
  type Item,
} from '@damn/shared';
import { campLayout } from './campLayout.js';
import type { CampScene } from './campScene.js';
import './characters.css';
import { ratingsOf } from './classRatings.js';
import { shapeOf, slotContent } from './itemInfo.js';
import { createBar, createButton, createIcon, createRating, el } from './ui/components.js';
import { formatLuck, formatPoints } from './ui/format.js';

type Child = Node | string;

/** Longer names do not fit in the panel in big letters. */
const BIG_NAME = 8;
const LAST_PLAYED = 'last-character';

const portrait = (id: ClassId, zoom: number) => createIcon(`characters/${id}/idle-down`, zoom);

/** The character played last in this browser, unless it may not remember anything. */
function lastPlayed() {
  try {
    return Number(localStorage.getItem(LAST_PLAYED));
  } catch {
    return 0;
  }
}

function rememberPlayed(id: number) {
  try {
    localStorage.setItem(LAST_PLAYED, String(id));
  } catch {
    // Then the first character is chosen next time.
  }
}

/** A button that submits its form. */
function submitButton(text: string) {
  const button = el('button', 'primary', text);
  button.type = 'submit';
  return button;
}

function input(name: string, maxLength: number) {
  const element = el('input');
  Object.assign(element, { name, maxLength, autocomplete: 'off' });
  return element;
}

/** Calls the character API. Throws an Error with a message for the player. */
async function api(path: string, body?: unknown): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(
      `/api/characters${path}`,
      body === undefined
        ? {}
        : {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          },
    );
  } catch {
    throw new Error('Cannot reach the server. Try again later.');
  }
  // The session ended elsewhere, and a fresh page shows the login form.
  if (response.status === 401) location.reload();
  if (!response.ok) throw new Error(((await response.json()) as { error: string }).error);
  return response;
}

/** The camp with the three character slots, the creation of a character and its deletion. */
export function createCharacterSelect(
  camp: Pick<CampScene, 'setFigures' | 'setDimmed'>,
  onPlay: (character: Character) => void,
) {
  const root = document.querySelector<HTMLElement>('#characters');
  if (!root) throw new Error('Missing #characters element');
  const show = (...children: Child[]) => root.replaceChildren(...children);
  const error = el('p', 'error');
  error.role = 'alert';
  const heading = (text: string) => el('h2', 'heading caps', text);
  /** The ID of the chosen character. It may be gone by now. */
  let chosenId = lastPlayed();

  async function refresh() {
    error.textContent = '';
    camp.setFigures([], null);
    showCamp([], error);
    let characters: Character[];
    try {
      ({ characters } = (await (await api('')).json()) as { characters: Character[] });
    } catch (problem) {
      error.textContent = (problem as Error).message;
      showCamp(
        [],
        error,
        createButton('Try again', () => void refresh()),
      );
      return;
    }
    const people = new Map<Character, HTMLButtonElement>();
    const sheet = el('section', 'window sheet');
    const choose = (character: Character) => {
      chosenId = character.id;
      for (const [other, button] of people) button.ariaPressed = String(other === character);
      camp.setFigures(characters, character.slot);
      sheet.ariaLabel = character.name;
      sheet.replaceChildren(...describe(character));
    };
    const slots = Array.from({ length: CHARACTER_SLOTS }, (_, i) => {
      const character = characters.find(({ slot }) => slot === i + 1);
      if (!character) return empty(i + 1);
      const button = person(character, () => choose(character));
      people.set(character, button);
      return button;
    });
    const chosen = characters.find(({ id }) => id === chosenId) ?? characters[0];
    if (chosen) {
      choose(chosen);
      showCamp(slots, sheet);
    } else
      showCamp(
        slots,
        el('p', '', 'Nobody sits by the fire yet.'),
        createButton('New character', () => createForm(1), 'primary'),
      );
  }

  /** Shows the places by the fire, and beside them the sheet of a character or something else. */
  function showCamp(slots: HTMLButtonElement[], ...side: HTMLElement[]) {
    camp.setDimmed(false);
    const [first] = side;
    const panel = first?.classList.contains('sheet')
      ? first
      : el('section', 'window notice', ...side);
    const title = el('h2', 'heading caps', 'Who goes tonight?');
    show(el('div', 'camp', title, ...slots, panel));
    layOut();
  }

  /** Puts everything where the scene has drawn its place. */
  function layOut() {
    const element = root?.querySelector<HTMLElement>('.camp');
    if (!element) return;
    const { width, height, title, slots, panel, labelWidth } = campLayout(innerWidth, innerHeight);
    const place = (target: HTMLElement | null, values: Record<string, number>) => {
      for (const [name, value] of Object.entries(values))
        target?.style.setProperty(`--${name}`, String(value));
    };
    place(element, { width, height, label: labelWidth });
    place(element.querySelector('h2'), title);
    place(element.querySelector('section'), panel);
    element.querySelectorAll<HTMLElement>('.place').forEach((button, i) => {
      const spot = slots[i];
      if (spot) place(button, { ...spot });
    });
  }
  window.addEventListener('resize', layOut);

  /** Only the texts of a character, which the scene draws above them. */
  function person({ name, level }: Character, onClick: () => void) {
    const button = createButton('', onClick, 'place');
    button.append(
      el('span', 'figure'),
      el('span', 'name', name),
      el('span', 'level', `Lv ${level}`),
    );
    button.ariaLabel = `Choose ${name}`;
    return button;
  }

  function empty(slot: number) {
    const button = createButton('', () => createForm(slot), 'place empty');
    const shape = portrait(CLASSES[0].id, 3);
    shape.classList.add('silhouette');
    button.append(
      el('span', 'figure', shape, el('span', 'heading', '+')),
      el('span', 'name', 'New character'),
    );
    button.ariaLabel = `Create a character in slot ${slot}`;
    return button;
  }

  /** What the character has achieved and wears, and what can be done with it. */
  function describe(character: Character): Child[] {
    const { name, class: classId, level, xp, points, luck, deaths, bosses, lastPlace } = character;
    const bar = createBar('xp', 'Experience');
    // On the highest level there is nothing more to gain.
    if (level < MAX_LEVEL) bar.set(xp, xpToNext(level));
    else bar.set(1, 1);
    const carried: (Item | undefined)[] = [];
    for (const { position, item } of character.equipped) carried[position] = ITEMS.get(item);
    const equipment = equipmentOf(carried);
    const beaten = bosses.filter((kind) => BOSSES.includes(kind));
    const secrets = bosses.length - beaten.length;
    const rows = [
      ['Points', formatPoints(points)],
      ['Luck', formatLuck(luck)],
      ['Last seen', lastPlace ?? 'Nowhere yet', 'place-name'],
      ['Bosses beaten', `${beaten.length} of ${BOSSES.length}`],
      // Nobody is told that there are any.
      ...(secrets > 0 ? [['Secret bosses beaten', String(secrets)] as const] : []),
      ['Deaths', deaths.toLocaleString('en'), deaths > 0 ? 'error' : ''],
    ] as const;
    const play = createButton(
      'Play',
      () => {
        rememberPlayed(character.id);
        onPlay(character);
      },
      'primary',
    );
    play.ariaLabel = `Play ${name}`;
    const remove = createButton('Delete', () => confirmDeletion(character), 'link');
    remove.ariaLabel = `Delete ${name}`;
    return [
      el('h3', name.length > BIG_NAME ? 'title' : 'title heading', name),
      el('p', '', `${classOf(classId).name} · Lv ${level}`),
      bar.root,
      el(
        'div',
        'worn',
        ...ITEM_KINDS.map((kind) => {
          const item = equipment[kind];
          const icon = createIcon(item ? slotContent(item).icon : shapeOf(kind, classId));
          if (!item) icon.classList.add('silhouette');
          const slot = el('span', `slot ${item?.rarity ?? 'basic'}`, icon);
          slot.role = 'img';
          slot.ariaLabel = slot.title = item?.name ?? 'Nothing';
          return slot;
        }),
      ),
      el(
        'dl',
        'stats',
        ...rows.flatMap(([label, value, className = '']) => [
          el('dt', 'muted caps', label),
          el('dd', className, value),
        ]),
      ),
      el('div', 'actions', play, remove),
    ];
  }

  /**
   * A form whose submission shows what went wrong, or returns to the slots. `layOut` arranges what
   * is in it.
   */
  function form(
    className: string,
    submit: string,
    send: () => Promise<unknown>,
    layOut: (back: HTMLButtonElement, ok: HTMLButtonElement) => Child[],
  ) {
    error.textContent = '';
    const ok = submitButton(submit);
    const back = createButton('Back', () => void refresh());
    const element = el('form', className, ...layOut(back, ok));
    // The server explains what is wrong, so the browser's own messages never appear.
    element.noValidate = true;
    element.addEventListener('submit', (event) => {
      event.preventDefault();
      ok.disabled = back.disabled = true;
      error.textContent = '';
      send().then(
        () => void refresh(),
        (problem: Error) => {
          ok.disabled = back.disabled = false;
          error.textContent = problem.message;
        },
      );
    });
    camp.setDimmed(true);
    show(element);
  }

  /** What the chosen class looks like, what it is good at and what its class item does. */
  function describeClass(id: ClassId): Child[] {
    const { name, role, itemEffect } = classOf(id);
    const [, classItem] = startingItems(id);
    return [
      el('div', 'portrait', portrait(id, 4)),
      el(
        'div',
        'about',
        el('h3', 'heading title', name),
        el('p', 'muted', role),
        el(
          'dl',
          'caps muted',
          ...ratingsOf(id).flatMap(({ label, value }) => [
            el('dt', '', label),
            el('dd', '', createRating(value)),
          ]),
        ),
      ),
      el(
        'div',
        'class-item',
        el('span', 'slot basic', ...(classItem ? [createIcon(slotContent(classItem).icon)] : [])),
        el('div', '', el('h4', 'title', CLASS_ITEMS[id].name), el('p', '', itemEffect)),
      ),
    ];
  }

  function createForm(slot: number) {
    let chosen: ClassId = CLASSES[0].id;
    const preview = el('section', 'window preview', ...describeClass(chosen));
    preview.ariaLive = 'polite';
    const options = CLASSES.map(({ id, name }) => {
      const radio = el('input');
      Object.assign(radio, { type: 'radio', name: 'class', checked: id === chosen });
      radio.addEventListener('change', () => {
        chosen = id;
        preview.replaceChildren(...describeClass(id));
      });
      return el('label', 'class', radio, portrait(id, 2), el('span', 'sr-only', name));
    });
    const name = input('character', 16);
    form(
      'create',
      'Create',
      async () => {
        const problem = checkCharacterName(name.value.trim());
        if (problem) throw new Error(problem);
        const created = await api('', { slot, class: chosen, name: name.value });
        chosenId = ((await created.json()) as { id: number }).id;
      },
      (back, ok) => [
        heading('New character'),
        el(
          'div',
          'panes',
          el('fieldset', 'window', el('legend', 'sr-only', 'Class'), ...options),
          preview,
        ),
        el('div', 'actions', back, el('label', 'field', el('span', '', 'Name'), name), ok),
        error,
      ],
    );
    name.focus();
  }

  function confirmDeletion({ id, name }: Character) {
    const typed = input('confirm', 16);
    form(
      'window delete',
      'Delete for good',
      () => api('/delete', { id, name: typed.value }),
      (back, ok) => [
        el('h2', 'title caps', `Delete ${name}?`),
        el('p', '', 'The character, its level and its items are gone for good.'),
        el('label', 'confirm', `Type ${name} to confirm`, typed),
        error,
        el('div', 'actions', back, ok),
      ],
    );
    typed.focus();
  }

  return { refresh: () => void refresh() };
}
