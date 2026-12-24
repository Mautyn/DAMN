import {
  Location,
  LOCATION_NAMES,
  placeName,
  TICKS_PER_SECOND,
  type Vector,
  type Whereabouts,
} from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { context, pixelOf, pointAt, type Frame, type MapPicture } from './mapPicture.js';
import { listenToWheel } from './mouse.js';
import { createButton, el } from './ui/components.js';

/** The side of the map in art pixels. All of the Outlands fit when one pixel shows 8 tiles. */
export const SIDE = 128;
/** How many tiles one pixel can show, from near to far. */
const SCALES = [0.5, 1, 2, 4, 8];
/** How far from a marker a click still means that player, in art pixels. */
const REACH = 5;

interface Size {
  width: number;
  height: number;
}

/** The nearest scale at which the whole map fits. */
export const wholeScale = ({ width, height }: Size) =>
  SCALES.find((scale) => Math.max(width, height) <= SIDE * scale) ?? 8;

/** The middle of the frame closest to the wanted one that shows nothing beyond the map. */
export function keepInside(wanted: Vector, { width, height }: Size, scale: number): Vector {
  const half = (SIDE / 2) * scale;
  const along = (at: number, size: number) =>
    size <= 2 * half ? size / 2 : Math.max(half, Math.min(size - half, at));
  return { x: along(wanted.x, width), y: along(wanted.y, height) };
}

/** Why the teleport to other players does not work now, or an empty text when it does. */
export function obstacleTo(
  location: Location,
  { pause, isFighting }: { pause: number; isFighting: boolean },
) {
  if (location !== Location.outlands)
    return `You can teleport to players in the ${LOCATION_NAMES[Location.outlands]}.`;
  if (isFighting) return 'You cannot teleport to players in a fight.';
  if (pause > 0) return `Ready in ${Math.ceil(pause / TICKS_PER_SECOND)} s.`;
  return '';
}

/** The big map, which zooms out until all of it is visible, and the players to teleport to. */
export function createMapWindow(picture: MapPicture, follow: (player: number) => void) {
  let location: Location = Location.town;
  let names = new Map<number, string>();
  let party = new Set<number>();
  let others: Whereabouts[] = [];
  let state = { pause: 0, isFighting: false };
  /** The middle of the Outlands, where the zones start. */
  let middle: Vector = { x: 0, y: 0 };
  let scale = 8;
  let centre: Vector = middle;
  let self: Vector | null = null;
  /** The player under the mouse, on the map or in the list. */
  let chosen: number | null = null;
  /** What the list shows, because new buttons would lose their clicks. */
  let shown = '';

  const canvas = el('canvas');
  canvas.role = 'img';
  canvas.ariaLabel = 'Map of the whole place';
  const paint = picture.painter(context(canvas, SIDE, SIDE));
  const nearer = createButton('+', () => zoom(-1, self ?? centre));
  nearer.ariaLabel = 'Zoom in';
  const farther = createButton('-', () => zoom(1, self ?? centre));
  farther.ariaLabel = 'Zoom out';
  const list = el('div', 'people');
  const note = el('p', 'muted');
  const close = createButton('Done', () => dialog.close(), 'primary');
  // Or space, held for the class item, would press the first player in the list.
  close.autofocus = true;
  const dialog = el(
    'dialog',
    'window map',
    el('h2', 'title caps', 'Map'),
    el(
      'div',
      'sides',
      canvas,
      el('div', 'side', el('h3', 'caps muted', 'Teleport to'), list, note),
    ),
    el('footer', '', nearer, farther, close),
  );
  dialog.ariaLabel = 'Map';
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
  // Otherwise a game key such as space would press the button that opened the window.
  dialog.addEventListener('close', () => (document.activeElement as HTMLElement | null)?.blur());

  const frame = (): Frame => ({ width: SIDE, height: SIDE, centre, scale });

  /** Goes a step nearer or farther. This point of the map stays where it is on the screen. */
  function zoom(step: number, around: Vector) {
    const size = picture.size();
    if (!size) return;
    const largest = SCALES.indexOf(wholeScale(size));
    const next = SCALES[Math.max(0, Math.min(largest, SCALES.indexOf(scale) + step))] ?? scale;
    const share = next / scale;
    const along = (axis: 'x' | 'y') => around[axis] + (centre[axis] - around[axis]) * share;
    centre = keepInside({ x: along('x'), y: along('y') }, size, next);
    scale = next;
    nearer.disabled = scale === SCALES[0];
    farther.disabled = scale === SCALES[largest];
  }

  /** The pixel of the canvas under the mouse. */
  function pixelUnder({ offsetX, offsetY }: MouseEvent): Vector {
    const pixel = canvas.clientWidth / SIDE;
    return { x: offsetX / pixel, y: offsetY / pixel };
  }

  function playerUnder(event: MouseEvent): number | null {
    const mouse = pixelUnder(event);
    const near = others
      .map((other) => {
        const { x, y } = pixelOf(other, frame());
        return { id: other.id, away: Math.hypot(x + 0.5 - mouse.x, y + 0.5 - mouse.y) };
      })
      .filter(({ away }) => away <= REACH)
      .sort((a, b) => a.away - b.away);
    return near[0]?.id ?? null;
  }

  function teleportTo(id: number) {
    if (obstacleTo(location, state)) return;
    follow(id);
    // The player may have to run, so the game comes back at once.
    dialog.close();
  }

  function choose(id: number | null) {
    if (id === chosen) return;
    chosen = id;
    canvas.title = (id !== null && names.get(id)) || '';
    canvas.style.cursor = id === null ? '' : 'pointer';
    for (const button of list.querySelectorAll('button'))
      button.classList.toggle('chosen', button.dataset.player === String(id));
  }

  canvas.addEventListener('mousemove', (event) => choose(playerUnder(event)));
  canvas.addEventListener('mouseleave', () => choose(null));
  canvas.addEventListener('click', (event) => {
    const id = playerUnder(event);
    if (id !== null) teleportTo(id);
  });
  listenToWheel(canvas, (step, event) => zoom(step, pointAt(pixelUnder(event), frame())));

  function createPlayer({ id, name, level, place }: ReturnType<typeof describe>) {
    const button = createButton('', () => teleportTo(id), id === chosen ? 'chosen' : '');
    button.append(
      el('span', party.has(id) ? 'title' : '', name),
      el('span', 'muted', `Lv ${level} · ${place}`),
    );
    button.ariaLabel = `Teleport to ${name}`;
    button.dataset.player = String(id);
    button.addEventListener('mouseenter', () => choose(id));
    button.addEventListener('mouseleave', () => choose(null));
    return button;
  }

  const describe = ({ id, level, x, y }: Whereabouts) => ({
    id,
    level,
    name: names.get(id) ?? '',
    place: placeName(location, Math.hypot(x - middle.x, y - middle.y)),
  });

  function show() {
    const obstacle = obstacleTo(location, state);
    const players = others
      .map(describe)
      // First the party, the others by name.
      .sort(
        (a, b) =>
          Number(party.has(b.id)) - Number(party.has(a.id)) ||
          a.name.localeCompare(b.name) ||
          a.id - b.id,
      );
    note.textContent = obstacle || (players.length === 0 ? 'Nobody else is here.' : '');
    note.hidden = note.textContent === '';
    const next = JSON.stringify([players, [...party]]);
    if (next !== shown) {
      shown = next;
      list.replaceChildren(...players.map(createPlayer));
    }
    for (const button of list.querySelectorAll('button')) button.disabled = obstacle !== '';
  }

  return {
    dialog,
    /** While it is open the character neither walks nor shoots. */
    isOpen: () => dialog.open,
    toggle() {
      if (dialog.open) return dialog.close();
      const size = picture.size();
      if (!size) return;
      // All of it, because the minimap shows what is near.
      scale = wholeScale(size);
      zoom(0, middle);
      choose(null);
      show();
      dialog.showModal();
    },
    receive(message: WorldMessage) {
      if (message.t === 'entered') {
        location = message.location;
        middle = { x: message.width / 2, y: message.height / 2 };
        others = [];
        state = { pause: 0, isFighting: false };
        // It would show another place.
        if (dialog.open) dialog.close();
      } else if (message.t === 'players')
        names = new Map(message.players.map(({ id, name }) => [id, name]));
      else if (message.t === 'party') party = new Set(message.members.map(({ id }) => id));
      else if (message.t === 'whereabouts') {
        others = message.players;
        state = message;
      } else return;
      if (dialog.open) show();
    },
    /** `position` is where the player is, or null before that is known. */
    update(position: Vector | null, angle: number) {
      self = position;
      if (dialog.open && position) paint(frame(), position, angle, chosen);
    },
  };
}
