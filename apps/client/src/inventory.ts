import {
  ALL_POSITIONS,
  BACKPACK_PAGES,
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
  PAGE_SLOTS,
  POSITIONS,
  FREE_STORAGE_PAGES,
  STORAGE_PAGES,
  WARES,
  waresOf,
  chestPages,
  STORAGE_PAGE_SLOTS,
  TICKS_PER_SECOND,
  type Carriable,
  type ClassId,
  type Elixirs,
} from '@damn/shared';
import type { Bag } from './bags.js';
import type { WorldMessage } from './connection.js';
import { canMove, describeElixir, describeItem, shapeOf, slotContent } from './itemInfo.js';
import { createPrice } from './shop.js';
import { createButton, createIcon, createItemWindow, createSlot, el } from './ui/components.js';

/** What the player asks the server for. */
interface Actions {
  move: (from: number, to: number) => void;
  drop: (position: number) => void;
  /** Takes what lies on the ground, by the ID of the drop. */
  pickUp: (drop: number) => void;
  /** Puts what lies on the ground in this position, and what is there on the ground. */
  swap: (drop: number, position: number) => void;
  drink: (position: number) => void;
  /** Buys another page of the chest, by its place in `WARES`. */
  buy: (ware: number) => void;
}

const CLASS_ITEM = ITEM_KINDS.indexOf('classItem');

/** How far the mouse moves, in pixels of the page, before a click becomes dragging. */
const DRAG_DISTANCE = 6;

/** On a Mac, Ctrl and a click open a menu. */
const SHORTCUT_KEY = navigator.platform.startsWith('Mac') ? 'Cmd' : 'Ctrl';

const EMPTY = ['No weapon', 'No class item', 'No armour', 'No ring'];

/** A place with more slots than fit on the screen, which shows one page of them at a time. */
interface Paged {
  name: string;
  /** Its first position. */
  first: number;
  /** Of the chest only those that the account has. */
  pages: number;
  /** How many slots a page has. */
  size: number;
  /** The page on the screen. */
  page: number;
}

/** The page of this place with the position, or null when it is somewhere else. */
function pageOf({ first, pages, size }: Paged, position: number) {
  const page = Math.floor((position - first) / size);
  return page >= 0 && page < pages ? page : null;
}

/**
 * The equipped items and a page of the backpack, with a description of the item under the mouse
 * next to them, a page of the chest while it is open, and the bag the player stands by. Items can be
 * dragged between slots, onto the ground, and in and out of the bag. A double click does what is
 * most likely wanted: it equips, takes off, drinks or takes the item.
 */
export function createInventory(actions: Actions, itemKeyName: () => string) {
  let classId: ClassId = CLASSES[0].id;
  let elixirs: Elixirs = {};
  let items: (Carriable | null)[] = Array.from({ length: ALL_POSITIONS }, () => null);
  /** The bag on the ground. Its items have the positions from `ALL_POSITIONS` on. */
  let bag: Bag | null = null;
  const backpack: Paged = {
    name: 'Backpack',
    first: ITEM_KINDS.length,
    pages: BACKPACK_PAGES,
    size: PAGE_SLOTS,
    page: 0,
  };
  const storage: Paged = {
    name: 'Chest',
    first: POSITIONS,
    pages: FREE_STORAGE_PAGES,
    size: STORAGE_PAGE_SLOTS,
    page: 0,
  };
  let coins = 0;
  /** The slot under the mouse, also an empty one, or the last one tapped with a finger. */
  let hovered: number | null = null;
  /** Whether the mouse is over the window of the chest, also while dragging. */
  let isOverChest = false;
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
    const slot = createSlot(emptyLabel, (event) => {
      // The end of dragging is a click too when it is over the slot where it began.
      if (drag?.picture) return;
      if (event.ctrlKey || event.metaKey) return moveAtOnce(position);
      if (!(event instanceof PointerEvent) || event.pointerType !== 'touch') return;
      hovered = hovered === position ? null : position;
      showDescription();
    });
    slot.root.addEventListener('dblclick', ({ ctrlKey, metaKey }) => {
      if (!drag?.picture && !ctrlKey && !metaKey) use(position);
    });
    slot.root.addEventListener('pointerenter', ({ pointerType }) => {
      if (pointerType === 'touch') return;
      hovered = position;
      showDescription();
    });
    slot.root.addEventListener('pointerleave', ({ pointerType }) => {
      if (pointerType === 'touch' || hovered !== position) return;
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
  /** The buttons with the numbers of all pages. */
  const tabs = [backpack, storage].flatMap((place) =>
    Array.from({ length: place === storage ? STORAGE_PAGES : place.pages }, (_, page) => {
      const button = createButton(String(page + 1), () => turnTo(place, page), 'page');
      button.ariaLabel = `${place.name} page ${page + 1}`;
      return { place, page, button };
    }),
  );
  const pagesOf = (place: Paged) =>
    el('nav', 'pages', ...tabs.filter((tab) => tab.place === place).map(({ button }) => button));
  const root = el(
    'div',
    'inventory',
    group('Equipment', 0, ITEM_KINDS.length),
    group('Backpack', ITEM_KINDS.length, POSITIONS),
    pagesOf(backpack),
  );
  const pageButton = createButton('', () => {}, 'add-page');
  const chest = el(
    'section',
    'window left-window chest',
    el('h2', 'title caps', 'Chest'),
    el('p', 'muted', 'For all characters'),
    group('Chest slots', POSITIONS, ALL_POSITIONS),
    pagesOf(storage),
    pageButton,
  );
  chest.ariaLabel = 'Chest';
  chest.hidden = true;
  chest.addEventListener('pointerenter', () => (isOverChest = true));
  chest.addEventListener('pointerleave', () => (isOverChest = false));
  const bagRoot = el('div', 'slots bag');
  bagRoot.role = 'group';
  bagRoot.ariaLabel = 'Bag';
  bagRoot.hidden = true;
  const description = el('div', 'item-description');
  // A focused button would be pressed again by game keys such as space.
  for (const part of [root, chest, bagRoot])
    part.addEventListener('mousedown', (event) => event.preventDefault());

  /** The first empty position of the backpack, or -1. */
  const freeSlot = () =>
    items.findIndex((item, position) => !item && !isEquipped(position) && !isStored(position));

  /** The first empty position on the open page of the chest, or else on any other, or -1. */
  function freeChestSlot() {
    const isFree = (position: number) =>
      isStored(position) && !items[position] && pageOf(storage, position) !== null;
    const onPage = items.findIndex((_, position) => isFree(position) && isOnScreen(position));
    return onPage >= 0 ? onPage : items.findIndex((_, position) => isFree(position));
  }

  /** Whether the position is not on a page that is turned away. */
  const isOnScreen = (position: number) =>
    isInBag(position) ||
    (isStored(position)
      ? pageOf(storage, position) === storage.page
      : (pageOf(backpack, position) ?? backpack.page) === backpack.page);

  function turnTo(place: Paged, next: number) {
    if (place.page === next) return;
    place.page = next;
    if (hovered !== null && !isOnScreen(hovered)) hovered = null;
    show();
  }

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

  /** What a double click does: its name, and `run` unless there is no room. Null for nothing. */
  function useOf(position: number, item: Carriable) {
    const moveTo = (label: string, to: number) => ({
      label,
      run: to < 0 ? null : () => request(() => actions.move(position, to)),
    });
    if (isInBag(position))
      return { label: 'take', run: freeSlot() < 0 ? null : () => pickUp(position) };
    if (isStored(position)) return moveTo('take', freeSlot());
    if (isEquipped(position)) return moveTo('take off', freeSlot());
    if (item.kind === 'elixir')
      return canDrink(classId, elixirs, item.stat)
        ? { label: 'drink', run: () => request(() => actions.drink(position)) }
        : null;
    const slot = ITEM_KINDS.indexOf(item.kind);
    return fits(item, slot, classId) ? moveTo('equip', slot) : null;
  }

  function use(position: number) {
    const item = itemAt(position);
    if (item) useOf(position, item)?.run?.();
  }

  /** Whether Ctrl and a click put the item in the chest. */
  const canStore = (position: number) =>
    !chest.hidden && !isInBag(position) && !isStored(position) && freeChestSlot() >= 0;

  /** Takes an item out of the bag or the chest, or puts it in the open chest. */
  function moveAtOnce(position: number) {
    if (isInBag(position) || isStored(position)) use(position);
    else if (itemAt(position) && canStore(position))
      request(() => actions.move(position, freeChestSlot()));
  }

  /** Whether something in the bag can change places with this position, also an empty one. */
  function canSwap(inBag: number, position: number) {
    const item = dropAt(inBag)?.item;
    return !!item && !isStored(position) && fits(item, position, classId);
  }

  function swap(inBag: number, position: number) {
    const drop = dropAt(inBag);
    if (drop) request(() => actions.swap(drop.id, position));
  }

  /** Whether a dragged item can go there. */
  const accepts = (from: number, to: number) =>
    isInBag(from)
      ? !isInBag(to) && canSwap(from, to)
      : isInBag(to)
        ? canSwap(to, from)
        : canMove(items, from, to, classId);

  /** What can be done with the item, because nothing on the screen would tell otherwise. */
  function gesturesOf(position: number, item: Carriable) {
    const onDoubleClick = useOf(position, item);
    const gestures: string[] = [];
    if (onDoubleClick)
      gestures.push(
        onDoubleClick.run ? `Double-click to ${onDoubleClick.label}` : 'Your backpack is full',
      );
    if (canStore(position)) gestures.push(`${SHORTCUT_KEY} + click to store`);
    if (chest.hidden && !isInBag(position)) gestures.push('Drag onto the game to drop');
    return gestures;
  }

  function createDescription(position: number, item: Carriable) {
    const root = createItemWindow(describe(position, item));
    const gestures = gesturesOf(position, item).map((text) => el('p', 'muted', text));
    if (gestures.length) root.append(el('div', '', ...gestures));
    return root;
  }

  function describe(position: number, item: Carriable) {
    if (item.kind === 'elixir') return describeElixir(item, classId, elixirs);
    // It may be loot for another class, or left in the chest by another character.
    const usable = (item.class ?? classId) === classId;
    const described = describeItem(item, classId, {
      compare: !isEquipped(position) && usable,
      equipment: equipmentOf(items),
      useKey: position === CLASS_ITEM ? itemKeyName() : undefined,
    });
    if (item.class && !usable)
      described.effects?.push(`Only the ${classOf(item.class).name} can equip it.`);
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
    markSlots(from);
    return picture;
  }

  /** Shows where the item dragged from here can go. */
  function markSlots(from: number) {
    [...slots, ...bagSlots].forEach(({ root }, position) => {
      root.classList.toggle('target', accepts(from, position));
      root.classList.toggle('dragged', position === from);
    });
  }

  /** Puts the item where the mouse button was released. */
  function finishDrag(from: number, { clientX, clientY }: PointerEvent) {
    const under = document.elementFromPoint(clientX, clientY);
    const to = [...slots, ...bagSlots].findIndex(({ root }) => root.contains(under));
    if (to >= 0) {
      if (!accepts(from, to)) return;
      if (isInBag(from)) swap(from, to);
      else if (isInBag(to)) swap(to, from);
      else request(() => actions.move(from, to));
      return;
    }
    if (isInBag(from)) return;
    // Notices and hints above the game do not get in the way. Nothing is thrown out of the chest.
    const isGround = !!under && !under.closest('.side-panel, .left-window, dialog');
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
      const slot = slots[position];
      if (slot) slot.root.hidden = !isOnScreen(position);
    });
    for (const { place, page, button } of tabs) {
      button.ariaPressed = String(page === place.page);
      button.hidden = page >= place.pages;
    }
    const next = waresOf('chest').find(
      (ware) => ware.shop === 'chest' && ware.page === storage.pages,
    );
    pageButton.hidden = !next;
    if (next) {
      pageButton.replaceChildren(next.name, createPrice(next.price));
      pageButton.disabled = coins < next.price;
      pageButton.onclick = () => actions.buy(WARES.indexOf(next));
    }
    if (drag?.picture) markSlots(drag.from);
    showDescription();
    showReadiness();
  }

  /** Describes the item under the mouse. */
  function showDescription() {
    // A dragged item passes over others, which would cover the ground it may fall on.
    const item = hovered === null || drag?.picture ? null : itemAt(hovered);
    description.replaceChildren(
      ...(item && hovered !== null ? [createDescription(hovered, item)] : []),
    );
  }

  /** `next` is the same object for as long as nothing in it changes. */
  function showBag(next: Bag | null) {
    if (bag === next) return;
    if (drag && isInBag(drag.from)) endDrag();
    bag = next;
    const drops = next?.items ?? [];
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
    isOverChest = false;
    if (!open && hovered !== null && isStored(hovered) && !isInBag(hovered)) hovered = null;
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
    /**
     * Turns to the next page of the backpack, or of the chest while the mouse is over it. With -1 to
     * the previous one, round and round.
     */
    turnPage(step: number) {
      const place = isOverChest ? storage : backpack;
      turnTo(place, (place.page + step + place.pages) % place.pages);
    },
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
      if (message.t === 'coins') {
        coins = message.coins;
        show();
      }
      if (message.t === 'unlocks') {
        const { pages } = storage;
        storage.pages = chestPages(message.unlocks);
        // The new page is what was paid for, so show it.
        if (!chest.hidden && storage.pages > pages) storage.page = pages;
        show();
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
      if (drag && items[drag.from] !== before[drag.from]) endDrag();
      // What has just come to the backpack or the chest should be seen, unless the page would turn
      // away under an item that is being dragged.
      for (const place of drag ? [] : [backpack, storage]) {
        const pages = items.flatMap((item, position) =>
          item && !before[position] ? (pageOf(place, position) ?? []) : [],
        );
        const [first] = pages;
        if (first !== undefined && !pages.includes(place.page)) turnTo(place, first);
      }
      show();
    },
  };
}
