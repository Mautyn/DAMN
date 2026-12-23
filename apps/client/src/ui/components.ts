import type { Potion, Rarity } from '@damn/shared';
import type { AnimationName } from '../atlas.js';
import atlas from '../generated/atlas.json';
import { formatChange } from './format.js';

type Child = Node | string;

/** Creates an element. Text is always inserted as text, never as HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...children);
  return element;
}

export function createButton(text: string, onClick: (event: MouseEvent) => void, className = '') {
  const button = el('button', className, text);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

/** A picture from the atlas. `zoom` is a whole number, so that pixels stay equal. */
export function createIcon(name: AnimationName, zoom = 1) {
  const key = atlas.animations[name][0] as keyof typeof atlas.frames;
  const icon = el('span', 'icon');
  for (const [property, value] of Object.entries({ ...atlas.frames[key].frame, zoom }))
    icon.style.setProperty(`--${property}`, String(value));
  return icon;
}

/** A small button with a picture. `label` is read by screen readers and shown under the mouse. */
export function createIconButton(name: AnimationName, label: string, onClick: () => void) {
  const button = createButton('', onClick, 'shortcut');
  button.append(createIcon(name));
  button.ariaLabel = button.title = label;
  // A focused button would be pressed again by game keys such as space.
  button.addEventListener('mousedown', (event) => event.preventDefault());
  return button;
}

/**
 * A bar of health, mana or experience, of the player or of a boss. `label` is read by screen
 * readers.
 */
export function createBar(kind: 'hp' | 'mana' | 'xp' | 'boss', label: string) {
  const text = el('span');
  const root = el('div', `bar ${kind}`, text);
  root.role = 'progressbar';
  root.ariaLabel = label;
  root.ariaValueMin = '0';
  return {
    root,
    /** A text of its own in place of the numbers. */
    setText(value: string) {
      text.textContent = value;
    },
    set(value: number, max: number) {
      const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
      root.style.setProperty('--value', String(share));
      root.ariaValueNow = String(value);
      root.ariaValueMax = String(max);
      // The one of experience is too thin for text, and a boss has its name there.
      if (kind === 'hp' || kind === 'mana') text.textContent = `${value}/${max}`;
    },
  };
}

/** A potion with its key and how many are left. A click drinks it, like the key. */
export function createPotion({ name, restores }: Potion, onClick: () => void) {
  const key = el('span', 'muted');
  const count = el('span');
  const root = createButton('', onClick, 'potion');
  root.append(key, createIcon(`ui/potions/${restores}`), count);
  // A focused button would be pressed again by game keys such as space.
  root.addEventListener('mousedown', (event) => event.preventDefault());
  return {
    root,
    set(left: number, keyName: string) {
      root.disabled = left === 0;
      count.textContent = String(left);
      // Longer names do not fit.
      key.textContent = keyName.length === 1 ? keyName : '';
      root.ariaLabel = `${name}: ${left}`;
      root.title = `${name} (${keyName})`;
    },
  };
}

/** A rating such as 3 out of 5. */
export function createRating(value: number, max = 5) {
  const segments = Array.from({ length: max }, (_, i) => el('i', i < value ? 'on' : ''));
  const root = el('div', 'rating', ...segments);
  root.role = 'img';
  root.ariaLabel = `${value} out of ${max}`;
  return root;
}

export interface SlotContent {
  name: string;
  icon: AnimationName;
  rarity: Rarity;
}

/** A place for an item. `emptyLabel` is read by screen readers when nothing is there. */
export function createSlot(emptyLabel: string, onClick?: (event: MouseEvent) => void) {
  const cooldown = el('span', 'cooldown');
  const root = createButton('', (event) => onClick?.(event));
  /** `shape` is a picture of what belongs here. An empty slot shows its silhouette. */
  const set = (item: SlotContent | null, shape?: AnimationName) => {
    root.className = `slot ${item?.rarity ?? 'basic'}`;
    root.ariaLabel = item?.name ?? emptyLabel;
    const picture = item?.icon ?? shape;
    const icon = picture && createIcon(picture);
    if (!item) icon?.classList.add('silhouette');
    root.replaceChildren(...(icon ? [icon] : []), cooldown);
  };
  const setCooldown = (seconds: number) => {
    cooldown.hidden = seconds <= 0;
    cooldown.textContent = String(Math.ceil(seconds));
  };
  set(null);
  setCooldown(0);
  return {
    root,
    set,
    /** Seconds until the item can be used again. */
    setCooldown,
    select(selected: boolean) {
      root.ariaPressed = String(selected);
    },
  };
}

export interface ItemDescription extends SlotContent {
  /** Elixirs have none. */
  tier?: number;
  /** `equipped` is the value of the item worn now. Without it nothing is compared. */
  stats: { label: string; value: number; equipped?: number }[];
  /** Sentences on what it does. */
  effects?: string[];
  set?: {
    name: string;
    /** How many of its parts the player wears, and how many there are. */
    worn: number;
    size: number;
    /** What wearing this many parts gives, and whether it works now. */
    bonuses: { parts: number; text: string; works: boolean }[];
  };
}

const createSetInfo = ({ name, worn, size, bonuses }: NonNullable<ItemDescription['set']>) =>
  el(
    'section',
    'set',
    el('h4', '', `${name} ${worn}/${size}`),
    ...bonuses.map(({ parts, text, works }) =>
      el('p', works ? 'better' : 'muted', `${parts} parts: ${text}`),
    ),
  );

/** A window that describes an item and compares it with the equipped one. */
export function createItemWindow(item: ItemDescription, actions: HTMLButtonElement[] = []) {
  const slot = el('span', `slot ${item.rarity}`, createIcon(item.icon));
  const rows = item.stats.flatMap(({ label, value, equipped }) => {
    const change = equipped === undefined ? null : formatChange(value, equipped);
    return [
      el('dt', '', label),
      el('dd', '', String(value)),
      el('dd', change?.kind ?? '', change?.text ?? ''),
    ];
  });
  return el(
    'article',
    `window item caps ${item.rarity}`,
    el(
      'header',
      '',
      slot,
      el(
        'div',
        '',
        el('h3', '', item.name),
        el('p', 'muted', item.tier === undefined ? 'Elixir' : `${item.rarity} · Tier ${item.tier}`),
      ),
    ),
    el('dl', '', ...rows),
    ...(item.effects?.length
      ? [el('div', '', ...item.effects.map((effect) => el('p', '', effect)))]
      : []),
    ...(item.set ? [createSetInfo(item.set)] : []),
    ...(actions.length ? [el('footer', '', ...actions)] : []),
  );
}
