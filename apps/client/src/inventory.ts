import {
  BACKPACK_SLOTS,
  CLASSES,
  fits,
  ITEM_KINDS,
  ITEMS,
  isEquipped,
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

const EMPTY = ['No weapon', 'No class item', 'No armour', 'No ring'];

/** The equipped items and the backpack, with a description of the chosen item next to them. */
export function createInventory(actions: Actions, itemKeyName: () => string) {
  let classId: ClassId = CLASSES[0].id;
  let items: (Item | null)[] = Array.from({ length: POSITIONS }, () => null);
  let selected: number | null = null;
  /** The server answers one request at a time and ignores others until then. */
  let waiting = false;
  /** When the effect of the class item ends and when the item works again, in milliseconds. */
  let ends = 0;
  let ready = 0;

  const slots = items.map((_, position) =>
    createSlot(EMPTY[position] ?? 'Empty backpack slot', () => {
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
  const description = el('div', 'description');
  // A focused button would be pressed again by game keys such as space.
  for (const part of [root, description])
    part.addEventListener('mousedown', (event) => event.preventDefault());

  const freeSlot = () => items.findIndex((item, position) => !item && !isEquipped(position));

  function request(send: () => void) {
    if (waiting) return;
    waiting = true;
    send();
  }

  function createDescription(position: number, item: Item) {
    const worn = isEquipped(position);
    const place = ITEM_KINDS.indexOf(item.kind);
    const target = worn ? freeSlot() : place;
    const move = createButton(
      worn ? 'Unequip' : 'Equip',
      () => request(() => actions.move(position, target)),
      'primary',
    );
    move.disabled = target < 0 || !fits(item, target, classId);
    const drop = createButton('Drop', () => request(() => actions.drop(position)));
    const compared = { compare: !worn, worn: items[place] ?? undefined };
    const described = describeItem(item, classId, compared);
    if (position === CLASS_ITEM) described.effects?.push(`Press ${itemKeyName()} to use it.`);
    return createItemWindow(described, [move, drop]);
  }

  function showCooldown() {
    const now = performance.now();
    const slot = slots[CLASS_ITEM];
    slot?.root.classList.toggle('active', now < ends);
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
    showCooldown();
  }

  return {
    root,
    description,
    isFull: () =>
      items.filter((item, position) => item && !isEquipped(position)).length === BACKPACK_SLOTS,
    /** Runs `send` unless the server still works on the previous request. */
    request,
    receive(message: WorldMessage) {
      if (message.t === 'entered') {
        classId = message.class;
        ends = ready = 0;
      }
      if (message.t === 'status') {
        ends = performance.now() + (message.active / TICKS_PER_SECOND) * 1000;
        ready = ends + (message.cooldown / TICKS_PER_SECOND) * 1000;
      }
      // Snapshots come 20 times per second, so they also serve as a clock.
      showCooldown();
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
