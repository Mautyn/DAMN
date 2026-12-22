import {
  CHARACTER_SLOTS,
  checkCharacterName,
  CLASSES,
  type Character,
  type ClassId,
} from '@damn/shared';
import { spriteCanvas } from './atlas.js';
import './characters.css';

type Child = Node | string;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element: HTMLElementTagNameMap[K] = document.createElement(tag);
  Object.assign(element, props);
  element.append(...children);
  return element;
}

/** Without `onclick` the button submits its form. */
const button = (label: string, onclick?: () => void, className = '') =>
  el('button', {
    type: onclick ? 'button' : 'submit',
    textContent: label,
    className,
    onclick: onclick ?? null,
  });
const classOf = (id: ClassId) => CLASSES.find((c) => c.id === id) ?? CLASSES[0];
const portrait = (id: ClassId) => spriteCanvas(`characters/${id}/idle-down`);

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
  const error = el('p', { role: 'alert' });

  async function refresh() {
    show(el('h2', { textContent: 'Choose your character' }), error);
    let characters: Character[];
    try {
      ({ characters } = (await (await api('')).json()) as { characters: Character[] });
    } catch (problem) {
      error.textContent = (problem as Error).message;
      root?.append(button('Try again', () => void refresh()));
      return;
    }
    const slots = Array.from({ length: CHARACTER_SLOTS }, (_, i) => {
      const character = characters.find(({ slot }) => slot === i + 1);
      return character ? taken(character) : empty(i + 1);
    });
    show(
      el('h2', { textContent: 'Choose your character' }),
      el('ul', {}, ...slots),
      el('p', { className: 'hint', textContent: 'Move with WASD, shoot with the mouse.' }),
      error,
    );
  }

  function taken(character: Character) {
    const { id, name, level, points } = character;
    const play = button('Play', () => onPlay(id));
    play.ariaLabel = `Play ${name}`;
    const remove = button('Delete', () => confirmDeletion(character), 'quiet');
    remove.ariaLabel = `Delete ${name}`;
    return el(
      'li',
      {},
      portrait(character.class),
      el('strong', { textContent: name }),
      el('span', { textContent: `${classOf(character.class).name}, level ${level}` }),
      el('span', { textContent: `${Math.floor(points)} points` }),
      play,
      remove,
    );
  }

  function empty(slot: number) {
    const create = button('Create', () => createForm(slot));
    create.ariaLabel = `Create a character in slot ${slot}`;
    return el('li', { className: 'empty' }, el('span', { textContent: 'Empty slot' }), create);
  }

  /** A form whose submission shows what went wrong, or returns to the slots. */
  function form(title: string, fields: Child[], submit: string, send: () => Promise<unknown>) {
    error.textContent = '';
    const ok = button(submit);
    const back = button('Back', () => void refresh(), 'quiet');
    const element = el(
      'form',
      {},
      el('h2', { textContent: title }),
      ...fields,
      error,
      el('div', { className: 'actions' }, back, ok),
    );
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
    const description = el('p', { textContent: CLASSES[0].description });
    const options = CLASSES.map(({ id, name, description: text }): HTMLElement => {
      const radio = el('input', { type: 'radio', name: 'class', checked: id === chosen });
      radio.addEventListener('change', () => {
        chosen = id;
        description.textContent = text;
      });
      return el('label', { className: 'class' }, radio, portrait(id), name);
    });
    const name = el('input', { name: 'character', maxLength: 16, required: true });
    name.autocomplete = 'off';
    form(
      'New character',
      [
        el('fieldset', {}, el('legend', { textContent: 'Class' }), ...options),
        description,
        el('label', {}, 'Name', name),
      ],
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
    const typed = el('input', { name: 'confirm', required: true });
    typed.autocomplete = 'off';
    form(
      `Delete ${name}?`,
      [
        el('p', { textContent: 'The character, its level and its items are gone for good.' }),
        el('label', {}, `Type ${name} to confirm`, typed),
      ],
      'Delete for good',
      () => api('/delete', { id, name: typed.value }),
    );
    typed.focus();
  }

  return { refresh: () => void refresh() };
}
