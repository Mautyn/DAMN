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
import type { Bag } from './bags.js';
import type { WorldMessage } from './connection.js';
import { canMove, describeElixir, describeItem, shapeOf, slotContent } from './itemInfo.js';
import { createButton, createIcon, createItemWindow, createSlot, el } from './ui/components.js';

/** What the player asks the server for. */
interface Actions {
  move: (from: number, to: number) => void;
  drop: (position: number) => void;
  /** Takes what lies on the ground, by the ID of the drop. */
  pickUp: (drop: number) => void;
  drink: (position: number) => void;
}

const CLASS_ITEM = ITEM_KINDS.indexOf('classItem');

/** How far the mouse moves, in pixels of the page, before a click becomes dragging. */
const DRAG_DISTANCE = 6;

const EMPTY = ['No weapon', 'No class item', 'No armour', 'No ring'];

/**
 * The equipped items and the backpack, with a description of the item under the mouse next to
 * them, the chest of the vault while it is open, and the bag the player stands by. A click chooses
 * an item: its description stays and has buttons. Items can be dragged between slots, onto the
 * ground and out of the bag.
 */
export function createInventory(actions: Actions, itemKeyName: () => string) {
  let classId: ClassId = CLASSES[0].id;
  let elixirs: Elixirs = {};
  let items: (Carriable | null)[] = Array.from({ length: ALL_POSITIONS }, () => null);
  /** The bag on the ground. Its items have the positions from `ALL_POSITIONS` on. */
  let bag: Bag | null = null;
  let selected: number | null = null;
  /** The slot under the mouse, also an empty one. A finger only chooses items. */
  let hovered: number | null = null;
  /** The server answers one request at a time and ignores others until then. */
  let waiting = false;
  /** When the effect of the class item ends and when the item works again, in milliseconds. */
  let ends = 0;
  let ready = 0;
  let mana = 0;

  /** The item under the mouse button. It has a picture once it moves with the mouse. */
  let drag: { from: number; x: number; y: number; picture: HTMLElement | null } | null = null;

  const isInBag = (position: number) => position >= ALL_POSITIONS;
  const dropAt = (position: number) => bag?.items[position - ALL_POSITIONS];
  const itemAt = (position: number) => items[position] ?? dropAt(position)?.item ?? null;

  function addSlot(position: number, emptyLabel: string) {
    const slot = createSlot(emptyLabel, () => {
      // The end of dragging is a click too when it is over the slot where it began.
      if (drag?.picture) return;
      selected = selected === position || !itemAt(position) ? null : position;
      show();
    });
    slot.root.addEventListener('pointerenter', ({ pointerType }) => {
      if (pointerType === 'touch') return;
      hovered = position;
      showDescription();
    });
    slot.root.addEventListener('pointerleave', () => {
      if (hovered !== position) return;
      hovered = null;
      showDescription();
    });
    slot.root.addEventListener('pointerdown', ({ button, clientX: x, clientY: y }) => {
      if (button === 0 && itemAt(position)) drag = { from: position, x, y, picture: null };
    });
    return slot;
  }
  const slots = items.map((_, position) =>
    addSlot(position, EMPTY[position] ?? `Empty ${isStored(position) ? 'chest' : 'backpack'} slot`),
  );
  let bagSlots: typeof slots = [];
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
  const bagRoot = el('div', 'slots bag');
  bagRoot.role = 'group';
  bagRoot.ariaLabel = 'Bag';
  bagRoot.hidden = true;
  const description = el('div', 'item-description');
  // A focused button would be pressed again by game keys such as space.
  for (const part of [root, chest, bagRoot, description])
    part.addEventListener('mousedown', (event) => event.preventDefault());

  /** The first empty position of the backpack or of the chest, or -1. */
  const freeSlot = (stored = false) =>
    items.findIndex(
      (item, position) => !item && !isEquipped(position) && isStored(position) === stored,
    );

  /** Runs `send` unless the server still works on the previous request. */
  function request(send: () => void) {
    if (waiting) return;
    waiting = true;
    send();
  }

  function pickUp(position: number) {
    const drop = dropAt(position);
    if (drop) request(() => actions.pickUp(drop.id));
  }

  /** Whether a dragged item can go there. From a bag it goes to the backpack. */
  const accepts = (from: number, to: number) =>
    isInBag(from)
      ? !items[to] && !isEquipped(to) && !isStored(to)
      : canMove(items, from, to, classId);

  function createTakeButton(position: number) {
    const button = createButton('Take', () => pickUp(position), 'primary');
    button.disabled = freeSlot() < 0;
    return button;
  }

  function drinkButton(position: number, { stat }: Elixir) {
    const button = createButton('Drink', () => request(() => actions.drink(position)), 'primary');
    button.disabled = !canDrink(classId, elixirs, stat);
    return button;
  }

  function createButtons(position: number, item: Carriable) {
    const worn = isEquipped(position);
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
    if (isInBag(position)) return [createTakeButton(position)];
    if (isStored(position)) return [moveTo('Take', freeSlot(), 'primary')];
    return [
      item.kind === 'elixir' ? drinkButton(position, item) : equipButton(item),
      // The chest takes the place of dropping, so that both fit side by side.
      chest.hidden
        ? createButton('Drop', () => request(() => actions.drop(position)))
        : moveTo('Store', freeSlot(true)),
    ];
  }

  function createDescription(position: number, item: Carriable) {
    // On its way to the buttons the mouse would leave the slot, so they wait for a click.
    if (position === selected)
      return createItemWindow(describe(position, item), createButtons(position, item));
    const root = createItemWindow(describe(position, item));
    root.append(el('p', 'muted', 'Click for actions'));
    return root;
  }

  function describe(position: number, item: Carriable) {
    if (item.kind === 'elixir') return describeElixir(item, classId, elixirs);
    // It may be loot for another class, or left in the chest by another character.
    const usable = (item.class ?? classId) === classId;
    const compared = { compare: !isEquipped(position) && usable, equipment: equipmentOf(items) };
    const described = describeItem(item, classId, compared);
    if (item.class && !usable)
      described.effects?.push(`Only the ${classOf(item.class).name} can equip it.`);
    if (position === CLASS_ITEM) described.effects?.push(`Press ${itemKeyName()} to use it.`);
    return described;
  }

  function endDrag() {
    if (!drag) return;
    drag.picture?.remove();
    drag = null;
    showDescription();
    for (const { root } of [...slots, ...bagSlots]) root.classList.remove('target', 'dragged');
  }

  function startDrag(from: number, item: Carriable) {
    const picture = el('div', 'drag-picture', createIcon(slotContent(item).icon));
    document.body.append(picture);
    slots.forEach(({ root }, to) => root.classList.toggle('target', accepts(from, to)));
    [...slots, ...bagSlots][from]?.root.classList.add('dragged');
    return picture;
  }

  /** Puts the item where the mouse button was released. */
  function finishDrag(from: number, { clientX, clientY }: PointerEvent) {
    const under = document.elementFromPoint(clientX, clientY);
    const to = slots.findIndex(({ root }) => root.contains(under));
    if (to >= 0) {
      if (!accepts(from, to)) return;
      if (isInBag(from)) pickUp(from);
      else request(() => actions.move(from, to));
      return;
    }
    if (isInBag(from)) return;
    // The chest is not a place to throw things out of.
    const isGround = under instanceof HTMLCanvasElement && !under.closest('.side-panel');
    if (isGround && !isStored(from)) request(() => actions.drop(from));
  }

  window.addEventListener('pointermove', ({ clientX: x, clientY: y }) => {
    if (!drag) return;
    const item = itemAt(drag.from);
    if (!item) return endDrag();
    if (!drag.picture && Math.hypot(x - drag.x, y - drag.y) < DRAG_DISTANCE) return;
    if (!drag.picture) {
      drag.picture = startDrag(drag.from, item);
      showDescription();
    }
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
    bagSlots.forEach((slot, i) => slot.select(ALL_POSITIONS + i === selected));
    showDescription();
    showReadiness();
  }

  /** Describes the item under the mouse, or else the chosen one. */
  function showDescription() {
    // A dragged item passes over others, which would cover the ground it may fall on.
    const isOverItem = hovered !== null && !drag?.picture && itemAt(hovered);
    const position = isOverItem ? hovered : selected;
    const item = position === null ? null : itemAt(position);
    description.replaceChildren(
      ...(item && position !== null ? [createDescription(position, item)] : []),
    );
  }

  /** `next` is the same object for as long as nothing in it changes. */
  function showBag(next: Bag | null) {
    if (bag === next) return;
    // The chosen item may have moved to another slot, or be gone.
    const chosen = selected === null ? undefined : dropAt(selected)?.id;
    if (drag && isInBag(drag.from)) endDrag();
    bag = next;
    const drops = next?.items ?? [];
    if (chosen !== undefined) {
      const at = drops.findIndex(({ id }) => id === chosen);
      selected = at < 0 ? null : ALL_POSITIONS + at;
    }
    // The mouse stays where it is, whatever lies there now.
    if (hovered !== null && isInBag(hovered) && !dropAt(hovered)) hovered = null;
    bagSlots = drops.map(({ item }, i) => {
      const slot = addSlot(ALL_POSITIONS + i, '');
      slot.set(slotContent(item));
      return slot;
    });
    bagRoot.replaceChildren(...bagSlots.map((slot) => slot.root));
    bagRoot.hidden = !next;
    show();
  }

  function showChest(open: boolean) {
    if (chest.hidden !== open) return;
    chest.hidden = !open;
    const isInChest = (position: number | null) =>
      position !== null && isStored(position) && !isInBag(position);
    if (!open && isInChest(selected)) selected = null;
    if (!open && isInChest(hovered)) hovered = null;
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
    /** The items in the bag the player stands by. Hidden when there is none. */
    bag: bagRoot,
    showBag,
    /** Takes the item under the mouse out of the bag, or else the chosen one or the first one. */
    takeFromBag: () =>
      pickUp([hovered, selected].find((at) => at !== null && isInBag(at)) ?? ALL_POSITIONS),
    isChestOpen: () => !chest.hidden,
    openChest: () => showChest(true),
    closeChest: () => showChest(false),
    isFull: () =>
      items.filter((item, position) => item && !isEquipped(position) && !isStored(position))
        .length === BACKPACK_SLOTS,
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
