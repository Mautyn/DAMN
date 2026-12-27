import { bind, canBind, type Action, type SettingsStore } from './settings.js';
import { createButton, el } from './ui/components.js';

const ACTIONS: Record<Action, string> = {
  up: 'Up',
  left: 'Left',
  down: 'Down',
  right: 'Right',
  rotateLeft: 'Turn left',
  rotateRight: 'Turn right',
  resetView: 'Reset view',
  item: 'Item',
  healthPotion: 'Heal',
  manaPotion: 'Mana',
  interact: 'Interact',
  teleport: 'Teleport',
  map: 'Map',
  character: 'Character',
  party: 'Party',
  ranking: 'Ranking',
};

/** "KeyW" reads as "W" and "ArrowLeft" as "Arrow left". */
export const nameOf = (code: string) =>
  code.replace(/^(Key|Digit)/, '').replace(/(?<=[a-z])(?=[A-Z0-9])/g, ' ');

/**
 * The window with the settings, which Escape opens and closes too, and a button for the screens that
 * have none of their own.
 */
export function createSettingsWindow(settings: SettingsStore, onEffects: () => void) {
  const slider = (label: string, name: 'music' | 'effects' | 'turning') => {
    const input = el('input');
    input.type = 'range';
    input.max = '100';
    input.step = '5';
    input.value = String(Math.round(settings.get()[name] * 100));
    input.addEventListener('input', () => settings.set({ [name]: Number(input.value) / 100 }));
    return { input, row: el('label', 'field', el('span', '', label), input) };
  };
  const music = slider('Music', 'music');
  const effects = slider('Effects', 'effects');
  const turning = slider('Turn speed', 'turning');
  // Lets the player hear how loud effects are now.
  effects.input.addEventListener('change', onEffects);

  const toggle = (label: string, name: 'projectiles' | 'rim') => {
    const button = createButton('', () => settings.set({ [name]: !settings.get()[name] }));
    button.role = 'switch';
    button.ariaLabel = label;
    settings.subscribe((current) => {
      button.textContent = current[name] ? 'On' : 'Off';
      button.ariaChecked = String(current[name]);
    });
    return el('div', 'option', el('span', 'caps muted', label), button);
  };

  /** Why the last key was refused. */
  const message = el('p', 'worse');
  message.role = 'alert';
  /** The action waiting for its new key. */
  let binding: Action | null = null;
  const keys = (Object.keys(ACTIONS) as Action[]).map((action) => {
    const button = createButton('', () => {
      binding = action;
      message.textContent = '';
      showKeys();
    });
    button.addEventListener('blur', () => {
      if (binding !== action) return;
      binding = null;
      showKeys();
    });
    return { action, button };
  });
  function showKeys() {
    for (const { action, button } of keys) {
      button.textContent = binding === action ? 'Press…' : nameOf(settings.get().keys[action]);
      button.ariaLabel = `${ACTIONS[action]}: ${button.textContent}`;
    }
  }
  settings.subscribe(showKeys);

  const close = createButton('Done', () => dialog.close(), 'primary');
  const dialog = el(
    'dialog',
    'window settings',
    el('h2', 'title caps', 'Settings'),
    el(
      'div',
      'pairs',
      music.row,
      effects.row,
      turning.row,
      toggle('Others’ shots', 'projectiles'),
      toggle('Hero outline', 'rim'),
      message,
    ),
    el(
      'div',
      'pairs',
      ...keys.map(({ action, button }) =>
        el('div', 'option', el('span', 'caps muted', ACTIONS[action]), button),
      ),
    ),
    close,
  );
  dialog.ariaLabel = 'Settings';

  dialog.addEventListener('keydown', (event) => {
    if (!binding) return;
    if (event.code === 'Tab') return;
    // Neither closes the window nor presses the button again.
    event.preventDefault();
    if (canBind(event.code)) settings.set({ keys: bind(settings.get().keys, binding, event.code) });
    else if (event.code && event.code !== 'Escape')
      message.textContent = `${nameOf(event.code)} cannot be used`;
    binding = null;
    showKeys();
  });
  dialog.addEventListener('close', () => {
    binding = null;
    message.textContent = '';
    showKeys();
    // Otherwise a game key such as space would press the button that opened the window.
    (document.activeElement as HTMLElement | null)?.blur();
  });

  const open = () => {
    if (!dialog.open) dialog.showModal();
  };
  const opener = createButton('Settings', open);
  opener.id = 'settings';
  window.addEventListener('keydown', (event) => {
    if (event.code !== 'Escape' || dialog.open || event.defaultPrevented) return;
    // Or the same key press would close the window again.
    event.preventDefault();
    open();
  });
  document.body.append(opener, dialog);

  return {
    open,
    /** While it is open the character neither walks nor shoots. */
    isOpen: () => dialog.open,
  };
}
