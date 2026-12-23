import {
  CLASSES,
  MAX_POTIONS,
  ownsDye,
  WARES,
  waresOf,
  whyNot,
  type ClassId,
  type Customer,
  type Dye,
  type Ware,
} from '@damn/shared';
import type { Texture } from 'pixi.js';
import type { WorldMessage } from './connection.js';
import { isUsual, paint } from './dyes.js';
import { createButton, createIcon, el } from './ui/components.js';
import { formatPoints } from './ui/format.js';

const STALLS = {
  potions: { title: 'Potions', words: 'She will not say what is in them.' },
  dyes: { title: 'Dyes', words: 'For all your characters. The colour never washes out.' },
} as const;
type Stall = keyof typeof STALLS;
/** How often a dye that changes is painted again. */
const REPAINT_MS = 450;

/** A price with the picture of a coin. */
export function createPrice(price: number) {
  const icon = createIcon('ui/groat/idle');
  icon.role = 'img';
  icon.ariaLabel = 'Groats';
  return el('span', 'price', icon, formatPoints(price));
}

interface Actions {
  /** By the place in `WARES`. */
  buy: (ware: number) => void;
  wear: (dye: Dye | null) => void;
}

/** The window of the stalls that sell something. */
export function createShop(frames: (classId: ClassId) => Texture, { buy, wear }: Actions) {
  let stall: Stall = 'potions';
  let classId: ClassId = CLASSES[0].id;
  let self = 0;
  let worn: Dye | null = null;
  let customer: Customer = { coins: 0, unlocks: [], potions: { health: 0, mana: 0 } };
  let timer: ReturnType<typeof setInterval> | undefined;

  const title = el('h2', 'title caps');
  const words = el('p', 'muted');
  const purse = el('p', 'purse');
  const list = el('div', 'list');
  const close = createButton('Done', () => dialog.close(), 'primary');
  const dialog = el('dialog', 'window shop', title, words, purse, list, close);

  const wearButton = (dye: Dye | null) => {
    const button = createButton(worn === dye ? 'Worn' : 'Wear', () => wear(dye));
    button.disabled = worn === dye;
    return button;
  };

  function buyButton(ware: Ware) {
    const reason = whyNot(ware, customer, MAX_POTIONS);
    const button = createButton(reason ?? 'Buy', () => buy(WARES.indexOf(ware)));
    button.disabled = reason !== null;
    return button;
  }

  function createRow(name: string, picture: HTMLElement, note: Node | string, button: HTMLElement) {
    const row = el('section', '', picture, el('h3', '', name), el('p', 'muted', note), button);
    row.ariaLabel = name;
    return row;
  }

  function createWare(ware: Ware) {
    if (ware.shop === 'potions') {
      const icon = createIcon(`ui/potions/${ware.potion}`, 2);
      const count = `${customer.potions[ware.potion]}/${MAX_POTIONS}`;
      const note = el('span', '', createPrice(ware.price), ` ${count}`);
      return [createRow(ware.name, icon, note, buyButton(ware))];
    }
    if (ware.shop !== 'dyes' || isUsual(classId, ware.dye)) return [];
    const isOwned = ownsDye(customer.unlocks, ware.dye);
    const time = performance.now() / 1000;
    return [
      createRow(
        ware.name,
        paint(frames(classId), classId, ware.dye, time),
        isOwned ? 'Yours' : createPrice(ware.price),
        isOwned ? wearButton(ware.dye) : buyButton(ware),
      ),
    ];
  }

  function show() {
    title.textContent = dialog.ariaLabel = STALLS[stall].title;
    words.textContent = STALLS[stall].words;
    purse.replaceChildren('You have ', createPrice(customer.coins));
    const usual = createRow(
      'Usual colours',
      paint(frames(classId), classId, null),
      'Free',
      wearButton(null),
    );
    list.replaceChildren(
      ...(stall === 'dyes' ? [usual] : []),
      ...waresOf(stall).flatMap(createWare),
    );
  }

  /** Paints only the dye that changes, so that nothing is replaced under the mouse. */
  function repaint() {
    const time = performance.now() / 1000;
    for (const ware of waresOf('dyes')) {
      if (ware.shop !== 'dyes' || ware.dye !== 'curse') continue;
      const picture = list.querySelector(`[aria-label="${ware.name}"] > canvas`);
      picture?.replaceWith(paint(frames(classId), classId, ware.dye, time));
    }
  }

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
    clearInterval(timer);
    // Otherwise a game key such as space would press the button that opened the window.
    (document.activeElement as HTMLElement | null)?.blur();
  });

  function update(changes: Partial<Customer>) {
    customer = { ...customer, ...changes };
    if (dialog.open) show();
  }

  return {
    dialog,
    /** While it is open the character neither walks nor shoots. */
    isOpen: () => dialog.open,
    open(next: Stall) {
      if (dialog.open) return;
      stall = next;
      show();
      dialog.showModal();
      if (stall === 'dyes') timer = setInterval(repaint, REPAINT_MS);
    },
    receive(message: WorldMessage) {
      if (message.t === 'entered') {
        classId = message.class;
        self = message.self;
      }
      if (message.t === 'coins') update({ coins: message.coins });
      if (message.t === 'unlocks') update({ unlocks: message.unlocks });
      if (message.t === 'players') {
        const dye = message.players.find(({ id }) => id === self)?.dye ?? null;
        if (dye === worn) return;
        worn = dye;
        update({});
      }
      if (message.t !== 'snapshot') return;
      const { healthPotions: health, manaPotions: mana } = message;
      const { potions } = customer;
      if (potions.health !== health || potions.mana !== mana) update({ potions: { health, mana } });
    },
  };
}
