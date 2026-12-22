import {
  CHARACTER_SLOTS,
  checkCharacterName,
  CLASS_ITEMS,
  CLASSES,
  classOf,
  startingItems,
  type Character,
  type ClassId,
} from '@damn/shared';
import './characters.css';
import { ratingsOf } from './classRatings.js';
import { slotContent } from './itemInfo.js';
import { createButton, createIcon, createRating, el } from './ui/components.js';
import { formatPoints } from './ui/format.js';

type Child = Node | string;

const portrait = (id: ClassId, zoom: number) => createIcon(`characters/${id}/idle-down`, zoom);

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

/** The three character slots, the creation of a character and its deletion. */
export function createCharacterSelect(onPlay: (character: Character) => void) {
  const root = document.querySelector<HTMLElement>('#characters');
  if (!root) throw new Error('Missing #characters element');
  const show = (...children: Child[]) => root.replaceChildren(...children);
  const error = el('p', 'error');
  error.role = 'alert';
  const heading = (text: string) => el('h2', 'heading caps', text);
  const slotsTitle = () => heading('Choose your character');

  async function refresh() {
    error.textContent = '';
    show(slotsTitle(), error);
    let characters: Character[];
    try {
      ({ characters } = (await (await api('')).json()) as { characters: Character[] });
    } catch (problem) {
      error.textContent = (problem as Error).message;
      root?.append(createButton('Try again', () => void refresh()));
      return;
    }
    const slots = Array.from({ length: CHARACTER_SLOTS }, (_, i) => {
      const character = characters.find(({ slot }) => slot === i + 1);
      // A screen has only one main action.
      return character ? taken(character, character === characters[0]) : empty(i + 1);
    });
    show(slotsTitle(), el('ul', '', ...slots), error);
  }

  function taken(character: Character, isMain: boolean) {
    const { name, level, points } = character;
    const play = createButton('Play', () => onPlay(character), isMain ? 'primary' : '');
    play.ariaLabel = `Play ${name}`;
    const remove = createButton('Delete', () => confirmDeletion(character), 'link');
    remove.ariaLabel = `Delete ${name}`;
    return el(
      'li',
      'window',
      portrait(character.class, 3),
      el('strong', 'title', name),
      el('span', '', `${classOf(character.class).name} · Lv ${level}`),
      el('span', 'muted', `${formatPoints(points)} points`),
      el('div', 'actions', play, remove),
    );
  }

  function empty(slot: number) {
    const create = createButton('Create', () => createForm(slot));
    create.ariaLabel = `Create a character in slot ${slot}`;
    const shape = portrait(CLASSES[0].id, 3);
    shape.classList.add('silhouette');
    return el('li', 'window', shape, el('span', 'faint', 'Empty slot'), create);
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
        await api('', { slot, class: chosen, name: name.value });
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
