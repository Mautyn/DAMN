import {
  ALL_POSITIONS,
  BACKPACK_SLOTS,
  CLASS_ITEMS,
  CLASSES,
  equipmentOf,
  fits,
  ITEM_KINDS,
  ITEMS,
  isEquipped,
  isStored,
  POSITIONS,
  TICKS_PER_SECOND,
  type ClassId,
  type Item,
} from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { describeItem, slotContent } from './itemInfo.js';
import { createButton, createItemWindow, createSlot, el } from './ui/components.js';

/** What the player asks the server for. */
interface Actions {
  move: (from: number, to: number) => void;
  drop: (position: number) => void;
}

const CLASS_ITEM = ITEM_KINDS.indexOf('classItem');

const nameOfClass = (id: ClassId | null) => CLASSES.find((entry) => entry.id === id)?.name;

const EMPTY = ['No weapon', 'No class item', 'No armour', 'No ring'];

/**
 * The equipped items and the backpack, with a description of the chosen item next to them, and the
 * chest of the vault while it is open.
 */
export function createInventory(actions: Actions, itemKeyName: () => string) {
  let classId: ClassId = CLASSES[0].id;
  let items: (Item | null)[] = Array.from({ length: ALL_POSITIONS }, () => null);
  let selected: number | null = null;
  /** The server answers one request at a time and ignores others until then. */
  let waiting = false;
  /** When the effect of the class item ends and when the item works again, in milliseconds. */
  let ends = 0;
  let ready = 0;
  let mana = 0;

  const slots = items.map((_, position) =>
    createSlot(EMPTY[position] ?? `Empty ${isStored(position) ? 'chest' : 'backpack'} slot`, () => {
      selected = selected === position || !items[position] ? null : position;
      show();
    }),
  );
  const group = (label: string, from: number, to: number) => {
    const root = el('div', 'slots', ...slots.slice(from, to).map((slot) => slot.root));
    root.role = 'group';
    root.ariaLabel = label;
    return root;
  };
  const root = el(
    'div',
    'inventory',
    group('Equipment', 0, ITEM_KINDS.length),
    group('Backpack', ITEM_KINDS.length, POSITIONS),
  );
  const chest = el(
    'section',
    'window chest',
    el('h2', 'title caps', 'Chest'),
    el('p', 'muted', 'Shared by all your characters'),
    group('Chest slots', POSITIONS, ALL_POSITIONS),
  );
  chest.ariaLabel = 'Chest';
  chest.hidden = true;
  const description = el('div', 'description');
  // A focused button would be pressed again by game keys such as space.
  for (const part of [root, chest, description])
    part.addEventListener('mousedown', (event) => event.preventDefault());

  /** The first empty position of the backpack or of the chest, or -1. */
  const freeSlot = (stored = false) =>
    items.findIndex(
      (item, position) => !item && !isEquipped(position) && isStored(position) === stored,
    );

  function request(send: () => void) {
    if (waiting) return;
    waiting = true;
    send();
  }

  function createDescription(position: number, item: Item) {
    const worn = isEquipped(position);
    const stored = isStored(position);
    const place = ITEM_KINDS.indexOf(item.kind);
    const moveTo = (label: string, target: number, className = '') => {
      const button = createButton(
        label,
        () => request(() => actions.move(position, target)),
        className,
      );
      button.disabled = target < 0 || !fits(item, target, classId);
      return button;
    };
    const buttons = stored
      ? [moveTo('Take', freeSlot(), 'primary')]
      : [
          moveTo(worn ? 'Unequip' : 'Equip', worn ? freeSlot() : place, 'primary'),
          // The chest takes the place of dropping, so that both fit side by side.
          chest.hidden
            ? createButton('Drop', () => request(() => actions.drop(position)))
            : moveTo('Store', freeSlot(true)),
        ];
    // Another character may have left it in the chest.
    const usable = (item.class ?? classId) === classId;
    const compared = { compare: !worn && usable, equipment: equipmentOf(items) };
    const described = describeItem(item, classId, compared);
    if (!usable) described.effects?.push(`Only the ${nameOfClass(item.class)} can equip it.`);
    if (position === CLASS_ITEM) described.effects?.push(`Press ${itemKeyName()} to use it.`);
    return createItemWindow(described, buttons);
  }

  /** Shows whether the class item is at work, recharging or too expensive. */
  function showReadiness() {
    const now = performance.now();
    const slot = slots[CLASS_ITEM];
    slot?.root.classList.toggle('active', now < ends);
    slot?.root.classList.toggle('drained', now >= ends && mana < CLASS_ITEMS[classId].mana);
    slot?.setCooldown(now < ends ? 0 : (ready - now) / 1000);
  }

  function show() {
    items.forEach((item, position) => {
      slots[position]?.set(item && slotContent(item));
      slots[position]?.select(position === selected);
    });
    const item = selected === null ? null : items[selected];
    description.replaceChildren(
      ...(item && selected !== null ? [createDescription(selected, item)] : []),
    );
    showReadiness();
  }

  function showChest(open: boolean) {
    if (chest.hidden !== open) return;
    chest.hidden = !open;
    if (!open && selected !== null && isStored(selected)) selected = null;
    show();
  }

  // Before the settings window hears the key, which would open instead.
  window.addEventListener('keydown', (event) => {
    if (event.code !== 'Escape' || chest.hidden || event.defaultPrevented) return;
    // An open dialog, such as the settings, closes first.
    if (document.querySelector('dialog[open]')) return;
    event.preventDefault();
    showChest(false);
  });

  return {
    root,
    description,
    chest,
    isChestOpen: () => !chest.hidden,
    openChest: () => showChest(true),
    closeChest: () => showChest(false),
    isFull: () =>
      items.filter((item, position) => item && !isEquipped(position) && !isStored(position))
        .length === BACKPACK_SLOTS,
    /** Runs `send` unless the server still works on the previous request. */
    request,
    receive(message: WorldMessage) {
      if (message.t === 'entered') {
        classId = message.class;
        ends = ready = 0;
        showChest(false);
      }
      if (message.t === 'status') {
        ends = performance.now() + (message.active / TICKS_PER_SECOND) * 1000;
        ready = ends + (message.cooldown / TICKS_PER_SECOND) * 1000;
      }
      if (message.t === 'snapshot') mana = message.mana;
      // Snapshots come 20 times per second, so they also serve as a clock.
      showReadiness();
      if (message.t !== 'inventory') return;
      waiting = false;
      const before = items;
      items = before.map(() => null);
      for (const { position, item } of message.items) items[position] = ITEMS.get(item) ?? null;
      // Something else is there now.
      if (selected !== null && items[selected] !== before[selected]) selected = null;
      show();
    },
  };
}
