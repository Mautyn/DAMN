import {
  ADMIN_ITEMS,
  CLASSES,
  classOf,
  DUNGEONS,
  isDungeon,
  ITEM_KINDS,
  Location,
  LOCATION_NAMES,
  MAX_LEVEL,
  ZONES,
  type AdminOrder,
  type Carriable,
  type ClassId,
  type DungeonLocation,
} from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { slotContent } from './itemInfo.js';
import { createButton, createSlot, el } from './ui/components.js';

type Kind = Carriable['kind'];
const KIND_NAMES: Record<Kind, string> = {
  weapon: 'Weapons',
  classItem: 'Class items',
  armour: 'Armour',
  ring: 'Rings',
  elixir: 'Elixirs',
};
const KINDS: readonly Kind[] = [...ITEM_KINDS, 'elixir'];
const PLACES = [Location.town, Location.vault, Location.mootHall, Location.outlands];
const DUNGEONS_BY_LEVEL = (Object.keys(DUNGEONS).map(Number) as DungeonLocation[]).sort(
  (a, b) => DUNGEONS[a].level - DUNGEONS[b].level,
);

const describe = (item: Carriable) =>
  item.kind === 'elixir' ? item.name : `${item.name} · ${item.rarity} · Tier ${item.tier}`;

/** The items of a kind that this class can use, whose names contain the text. */
export const findItems = (kind: Kind, classId: ClassId, text: string) =>
  ADMIN_ITEMS.filter(
    (item) =>
      item.kind === kind &&
      (item.kind === 'elixir' || (item.class ?? classId) === classId) &&
      describe(item).toLowerCase().includes(text.trim().toLowerCase()),
  );

/** The window in which admins change their own character to test the game, and its button. */
export function createAdminWindow(send: (order: AdminOrder, value: number) => void) {
  let isAdmin = false;
  let isImmortal = false;
  let level = 0;
  let location: Location = Location.town;
  let kind: Kind = 'weapon';
  let itemClass: ClassId = CLASSES[0].id;
  /** How many items the character carries, and the name of the one on its way to it. */
  let carried = 0;
  let given: string | null = null;

  const status = el('p', 'muted');
  status.role = 'status';
  const say = (text: string) => (status.textContent = text);

  // The hero.
  const slider = el('input');
  slider.type = 'range';
  slider.min = '1';
  slider.max = String(MAX_LEVEL);
  slider.ariaLabel = 'Level';
  const levelName = el('span');
  const showLevel = () => (levelName.textContent = `Level ${slider.value}`);
  slider.addEventListener('input', showLevel);
  const immortal = createButton('', () => send('immortal', isImmortal ? 0 : 1));
  immortal.role = 'switch';
  immortal.ariaLabel = 'Immortal';
  const setStats = (isFull: boolean) => {
    send('stats', Number(isFull));
    say(isFull ? `Level ${MAX_LEVEL} with all elixirs.` : 'Level 1 without elixirs.');
  };
  const hero = el(
    'div',
    'tab',
    el(
      'div',
      'level',
      levelName,
      slider,
      createButton('Set', () => {
        send('level', Number(slider.value));
        say(`Level ${slider.value}.`);
      }),
    ),
    el('div', 'option', el('span', 'caps muted', 'Immortal'), immortal),
    el(
      'div',
      'grid',
      createButton('Max stats', () => setStats(true)),
      createButton('Reset stats', () => setStats(false)),
    ),
    el('p', 'muted', 'Max stats: the highest level and every elixir the class can drink.'),
  );

  // Travelling closes the window, because the rest happens in the world.
  const go = (order: AdminOrder, value: number) => {
    send(order, value);
    dialog.close();
  };
  const toBoss = createButton('To the boss', () => go('boss', location));
  const travel = el(
    'div',
    'tab',
    toBoss,
    el(
      'div',
      'grid places',
      ...PLACES.map((place) => createButton(LOCATION_NAMES[place], () => go('travel', place))),
      ...ZONES.map(({ name }, i) => createButton(name, () => go('zone', i))),
    ),
    el(
      'div',
      'list',
      ...DUNGEONS_BY_LEVEL.map((dungeon) => {
        const name = LOCATION_NAMES[dungeon];
        const row = el(
          'section',
          '',
          el('span', '', name),
          el('span', 'muted', `Lv ${DUNGEONS[dungeon].level}`),
          createButton('Enter', () => go('travel', dungeon)),
          createButton('Boss', () => go('boss', dungeon)),
        );
        row.ariaLabel = name;
        return row;
      }),
    ),
  );

  // Items.
  const search = el('input');
  search.type = 'text';
  search.placeholder = 'Search';
  search.ariaLabel = 'Search items';
  search.addEventListener('input', () => showItems());
  const nextClass = createButton('', () => {
    const at = CLASSES.findIndex(({ id }) => id === itemClass);
    itemClass = (CLASSES[(at + 1) % CLASSES.length] ?? CLASSES[0]).id;
    showItems();
  });
  nextClass.title = 'Whose items to show';
  const kinds = KINDS.map((id) => ({
    id,
    button: createButton(KIND_NAMES[id], () => {
      kind = id;
      showItems();
    }),
  }));
  const found = el('div', 'found');
  const items = el(
    'div',
    'tab',
    el('div', 'grid', search, nextClass),
    el('div', 'grid places', ...kinds.map(({ button }) => button)),
    found,
  );
  function showItems() {
    nextClass.textContent = `For: ${classOf(itemClass).name}`;
    for (const { id, button } of kinds) button.ariaPressed = String(id === kind);
    const list = findItems(kind, itemClass, search.value).map((item) => {
      const { root, set } = createSlot('', () => {
        given = item.name;
        send('give', ADMIN_ITEMS.indexOf(item));
      });
      set(slotContent(item));
      root.title = describe(item);
      for (const event of ['mouseenter', 'focus'] as const)
        root.addEventListener(event, () => say(describe(item)));
      return root;
    });
    found.replaceChildren(...(list.length ? list : [el('p', 'muted', 'Nothing found.')]));
  }

  const tabs = Object.entries({ Hero: hero, Travel: travel, Items: items }).map(([name, body]) => ({
    body,
    button: createButton(name, () => open(body)),
  }));
  function open(body: HTMLElement) {
    for (const tab of tabs) {
      tab.body.hidden = tab.body !== body;
      tab.button.ariaPressed = String(tab.body === body);
    }
    say('');
  }

  const dialog = el(
    'dialog',
    'window admin',
    el('h2', 'title caps', 'Admin'),
    el('nav', 'grid places', ...tabs.map(({ button }) => button)),
    ...tabs.map(({ body }) => body),
    status,
    createButton('Done', () => dialog.close(), 'primary'),
  );
  dialog.ariaLabel = 'Admin';
  open(hero);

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
    // Otherwise a game key such as space would press the button that opened the window.
    (document.activeElement as HTMLElement | null)?.blur();
  });

  const toggle = () => {
    if (dialog.open) return dialog.close();
    slider.value = String(level);
    showLevel();
    showItems();
    say('');
    dialog.showModal();
  };
  const opener = createButton('', toggle, 'admin-opener');
  opener.hidden = true;

  function show() {
    opener.hidden = !isAdmin;
    opener.textContent = isImmortal ? 'Admin (F2): immortal' : 'Admin (F2)';
    immortal.textContent = isImmortal ? 'On' : 'Off';
    immortal.ariaChecked = String(isImmortal);
    toBoss.hidden = !isDungeon(location);
  }
  show();

  return {
    dialog,
    /** Hidden for everyone but admins. */
    opener,
    isAllowed: () => isAdmin,
    /** While it is open the character neither walks nor shoots. */
    isOpen: () => dialog.open,
    toggle,
    receive(message: WorldMessage) {
      switch (message.t) {
        case 'entered':
          location = message.location;
          itemClass = message.class;
          return show();
        case 'admin':
          isAdmin = true;
          isImmortal = message.isImmortal;
          return show();
        case 'snapshot':
          level = message.level;
          return;
        case 'inventory': {
          const { length } = message.items;
          if (given) say(length > carried ? `${given} is in your backpack.` : 'No free slot.');
          given = null;
          carried = length;
        }
      }
    },
  };
}
