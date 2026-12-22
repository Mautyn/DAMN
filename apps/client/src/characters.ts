import {
  CHARACTER_SLOTS,
  checkCharacterName,
  CLASSES,
  type Character,
  type ClassId,
} from '@damn/shared';
import './characters.css';
import { createButton, createIcon, el } from './ui/components.js';

type Child = Node | string;

const classOf = (id: ClassId) => CLASSES.find((c) => c.id === id) ?? CLASSES[0];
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
export function createCharacterSelect(onPlay: (character: number) => void) {
  const root = document.querySelector<HTMLElement>('#characters');
  if (!root) throw new Error('Missing #characters element');
  const show = (...children: Child[]) => root.replaceChildren(...children);
  const error = el('p', 'error');
  error.role = 'alert';
  const title = (text: string) => el('h2', 'title caps', text);
  // The logo of the scene already heads the slots, so their heading is only for screen readers.
  const slotsTitle = () => el('h2', 'sr-only', 'Choose your character');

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
      return character ? taken(character) : empty(i + 1);
    });
    show(
      slotsTitle(),
      el('ul', '', ...slots),
      el('p', 'hint muted', 'Move with the keyboard, shoot with the mouse.'),
      error,
    );
  }

  function taken(character: Character) {
    const { id, name, level, points } = character;
    const play = createButton('Play', () => onPlay(id), 'primary');
    play.ariaLabel = `Play ${name}`;
    const remove = createButton('Delete', () => confirmDeletion(character), 'link');
    remove.ariaLabel = `Delete ${name}`;
    return el(
      'li',
      'window',
      portrait(character.class, 2),
      el('strong', 'title', name),
      el('span', '', `${classOf(character.class).name} · Lv ${level}`),
      el('span', 'muted', `${Math.floor(points)} points`),
      el('div', 'actions', play, remove),
    );
  }

  function empty(slot: number) {
    const create = createButton('Create', () => createForm(slot));
    create.ariaLabel = `Create a character in slot ${slot}`;
    return el('li', 'window', el('span', 'faint', 'Empty slot'), create);
  }

  /** A form whose submission shows what went wrong, or returns to the slots. */
  function form(heading: string, fields: Child[], submit: string, send: () => Promise<unknown>) {
    error.textContent = '';
    const ok = submitButton(submit);
    const back = createButton('Back', () => void refresh(), 'link');
    const element = el(
      'form',
      'window',
      title(heading),
      ...fields,
      error,
      el('div', 'actions', back, ok),
    );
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

  function createForm(slot: number) {
    let chosen: ClassId = CLASSES[0].id;
    const description = el('p', 'description', CLASSES[0].description);
    const options = CLASSES.map(({ id, name, description: text }) => {
      const radio = el('input');
      Object.assign(radio, { type: 'radio', name: 'class', checked: id === chosen });
      radio.addEventListener('change', () => {
        chosen = id;
        description.textContent = text;
      });
      return el('label', 'class', radio, portrait(id, 1), name);
    });
    const name = input('character', 16);
    const fieldset = el('fieldset', '', el('legend', 'sr-only', 'Class'), ...options);
    form(
      'New character',
      [fieldset, description, el('label', 'field', el('span', '', 'Name'), name)],
      'Create',
      async () => {
        const problem = checkCharacterName(name.value.trim());
        if (problem) throw new Error(problem);
        await api('', { slot, class: chosen, name: name.value });
      },
    );
    name.focus();
  }

  function confirmDeletion({ id, name }: Character) {
    const typed = input('confirm', 16);
    form(
      `Delete ${name}?`,
      [
        el('p', '', 'The character, its level and its items are gone for good.'),
        el('label', 'confirm', `Type ${name} to confirm`, typed),
      ],
      'Delete for good',
      () => api('/delete', { id, name: typed.value }),
    );
    typed.focus();
  }

  return { refresh: () => void refresh() };
}
