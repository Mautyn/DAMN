import {
  ALL_POSITIONS,
  BACKPACK_SLOTS,
  canDrink,
  carriableOf,
  CLASS_ITEMS,
  CLASSES,
  classOf,
  equipmentOf,
  fits,
  ITEM_KINDS,
  isEquipped,
  isStored,
  POSITIONS,
  TICKS_PER_SECOND,
  type Carriable,
  type ClassId,
  type Elixir,
  type Elixirs,
  type Item,
} from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { canMove, describeElixir, describeItem, shapeOf, slotContent } from './itemInfo.js';
import { createButton, createIcon, createItemWindow, createSlot, el } from './ui/components.js';

/** What the player asks the server for. */
interface Actions {
  move: (from: number, to: number) => void;
  drop: (position: number) => void;
  drink: (position: number) => void;
}

const CLASS_ITEM = ITEM_KINDS.indexOf('classItem');

/** How far the mouse moves, in pixels of the page, before a click becomes dragging. */
const DRAG_DISTANCE = 6;

const EMPTY = ['No weapon', 'No class item', 'No armour', 'No ring'];

/**
 * The equipped items and the backpack, with a description of the chosen item next to them, and the
 * chest of the vault while it is open. Items can be dragged between slots and onto the ground.
 */
export function createInventory(actions: Actions, itemKeyName: () => string) {
  let classId: ClassId = CLASSES[0].id;
  let elixirs: Elixirs = {};
  let items: (Carriable | null)[] = Array.from({ length: ALL_POSITIONS }, () => null);
  let selected: number | null = null;
  /** The server answers one request at a time and ignores others until then. */
  let waiting = false;
  /** When the effect of the class item ends and when the item works again, in milliseconds. */
  let ends = 0;
  let ready = 0;
  let mana = 0;

  /** The item under the mouse button. It has a picture once it moves with the mouse. */
  let drag: { from: number; x: number; y: number; picture: HTMLElement | null } | null = null;

  const slots = items.map((_, position) =>
    createSlot(EMPTY[position] ?? `Empty ${isStored(position) ? 'chest' : 'backpack'} slot`, () => {
      // The end of dragging is a click too when it is over the slot where it began.
      if (drag?.picture) return;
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
    'window left-window chest',
    el('h2', 'title caps', 'Chest'),
    el('p', 'muted', 'Shared by all your characters'),
    group('Chest slots', POSITIONS, ALL_POSITIONS),
  );
  chest.ariaLabel = 'Chest';
  chest.hidden = true;
  const description = el('div', 'item-description');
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

  function drinkButton(position: number, { stat }: Elixir) {
    const button = createButton('Drink', () => request(() => actions.drink(position)), 'primary');
    button.disabled = !canDrink(classId, elixirs, stat);
    return button;
  }

  function createDescription(position: number, item: Carriable) {
    const worn = isEquipped(position);
    const stored = isStored(position);
    const moveTo = (label: string, target: number, className = '') => {
      const button = createButton(
        label,
        () => request(() => actions.move(position, target)),
        className,
      );
      button.disabled = target < 0 || !fits(item, target, classId);
      return button;
    };
    const equipButton = ({ kind }: Item) =>
      moveTo(worn ? 'Unequip' : 'Equip', worn ? freeSlot() : ITEM_KINDS.indexOf(kind), 'primary');
    const buttons = stored
      ? [moveTo('Take', freeSlot(), 'primary')]
      : [
          item.kind === 'elixir' ? drinkButton(position, item) : equipButton(item),
          // The chest takes the place of dropping, so that both fit side by side.
          chest.hidden
            ? createButton('Drop', () => request(() => actions.drop(position)))
            : moveTo('Store', freeSlot(true)),
        ];
    if (item.kind === 'elixir')
      return createItemWindow(describeElixir(item, classId, elixirs), buttons);
    // Another character may have left it in the chest.
    const usable = (item.class ?? classId) === classId;
    const compared = { compare: !worn && usable, equipment: equipmentOf(items) };
    const described = describeItem(item, classId, compared);
    if (item.class && !usable)
      described.effects?.push(`Only the ${classOf(item.class).name} can equip it.`);
    if (position === CLASS_ITEM) described.effects?.push(`Press ${itemKeyName()} to use it.`);
    return createItemWindow(described, buttons);
  }

  function endDrag() {
    drag?.picture?.remove();
    drag = null;
    for (const { root } of slots) root.classList.remove('target', 'dragged');
  }

  function startDrag(from: number, item: Carriable) {
    const picture = el('div', 'drag-picture', createIcon(slotContent(item).icon));
    document.body.append(picture);
    slots.forEach(({ root }, to) =>
      root.classList.toggle('target', canMove(items, from, to, classId)),
    );
    slots[from]?.root.classList.add('dragged');
    return picture;
  }

  /** Puts the item where the mouse button was released. */
  function finishDrag(from: number, { clientX, clientY }: PointerEvent) {
    const under = document.elementFromPoint(clientX, clientY);
    const to = slots.findIndex(({ root }) => root.contains(under));
    if (to >= 0) {
      if (canMove(items, from, to, classId)) request(() => actions.move(from, to));
      return;
    }
    // The chest is not a place to throw things out of.
    const isGround = under instanceof HTMLCanvasElement && !under.closest('.side-panel');
    if (isGround && !isStored(from)) request(() => actions.drop(from));
  }

  slots.forEach(({ root }, from) =>
    root.addEventListener('pointerdown', ({ button, clientX: x, clientY: y }) => {
      if (button === 0 && items[from]) drag = { from, x, y, picture: null };
    }),
  );
  window.addEventListener('pointermove', ({ clientX: x, clientY: y }) => {
    if (!drag) return;
    const item = items[drag.from];
    if (!item) return endDrag();
    if (!drag.picture && Math.hypot(x - drag.x, y - drag.y) < DRAG_DISTANCE) return;
    drag.picture ??= startDrag(drag.from, item);
    drag.picture.style.translate = `${x}px ${y}px`;
  });
  window.addEventListener('pointerup', (event) => {
    if (!drag) return;
    if (drag.picture) finishDrag(drag.from, event);
    // After the click that follows.
    setTimeout(endDrag);
  });
  window.addEventListener('pointercancel', endDrag);
  window.addEventListener('blur', endDrag);

  /** Shows whether the class item is at work, recharging or too expensive. */
  function showReadiness() {
    const now = performance.now();
    const slot = slots[CLASS_ITEM];
    slot?.root.classList.toggle('active', now < ends);
    slot?.root.classList.toggle('drained', mana < CLASS_ITEMS[classId].mana);
    slot?.setCooldown((ready - now) / 1000);
  }

  function show() {
    items.forEach((item, position) => {
      const kind = ITEM_KINDS[position];
      slots[position]?.set(item && slotContent(item), kind && shapeOf(kind, classId));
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
    if (event.code !== 'Escape' || event.defaultPrevented) return;
    // An open dialog, such as the settings, closes first.
    if (document.querySelector('dialog[open]')) return;
    if (!drag?.picture && chest.hidden) return;
    event.preventDefault();
    if (drag?.picture) endDrag();
    else showChest(false);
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
    /** The name of an item on the ground, with its class when that is not the player's. */
    nameOnGround: (item: Carriable) =>
      item.kind !== 'elixir' && item.class && item.class !== classId
        ? `${item.name} (${classOf(item.class).name})`
        : item.name,
    /** Runs `send` unless the server still works on the previous request. */
    request,
    receive(message: WorldMessage) {
      if (message.t === 'entered') {
        classId = message.class;
        ends = ready = 0;
        showChest(false);
      }
      if (message.t === 'status') {
        const now = performance.now();
        ends = now + (message.active / TICKS_PER_SECOND) * 1000;
        ready = now + (message.cooldown / TICKS_PER_SECOND) * 1000;
      }
      if (message.t === 'elixirs') {
        elixirs = message.elixirs;
        show();
      }
      if (message.t === 'snapshot') mana = message.mana;
      // Snapshots come 20 times per second, so they also serve as a clock.
      showReadiness();
      if (message.t !== 'inventory') return;
      waiting = false;
      const before = items;
      items = before.map(() => null);
      for (const { position, item } of message.items) items[position] = carriableOf(item) ?? null;
      // Something else is there now.
      if (selected !== null && items[selected] !== before[selected]) selected = null;
      if (drag && items[drag.from] !== before[drag.from]) endDrag();
      show();
    },
  };
}
