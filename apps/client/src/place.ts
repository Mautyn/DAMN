import { Location, monsterLevelsAt, placeName, zoneAt, type Vector } from '@damn/shared';
import type { WorldMessage } from './connection.js';
import { el } from './ui/components.js';

/** The most letters a name can have to leave room for the longest levels with `Lv`. */
const SHORT_NAME = 8;

/** The levels of the monsters around, such as `Lv 9–15`, on one line with the name of the zone. */
export function levelsAt(distance: number) {
  const { min, max } = monsterLevelsAt(distance);
  const levels = min === max ? `${min}` : `${min}–${max}`;
  return zoneAt(distance).name.length > SHORT_NAME ? levels : `Lv ${levels}`;
}

/** Where the player is: the location, or the zone of the Outlands with the levels of its monsters. */
export function createPlace() {
  const name = el('span');
  const level = el('span', 'muted');
  level.title = 'Levels of the monsters here';
  const root = el('p', 'row place', name, level);
  let location: Location = Location.town;
  /** The middle of the Outlands, where the zones start. */
  let centre: Vector = { x: 0, y: 0 };
  /** What is shown, because this is called on every frame. */
  let shown = '';

  return {
    root,
    receive(message: WorldMessage) {
      if (message.t !== 'entered') return;
      location = message.location;
      centre = { x: message.width / 2, y: message.height / 2 };
    },
    /** `position` is where the player is, or null before that is known. */
    update(position: Vector | null) {
      if (!position) return;
      const distance = Math.hypot(position.x - centre.x, position.y - centre.y);
      const where = placeName(location, distance);
      const monsters = location === Location.outlands ? levelsAt(distance) : '';
      if (where + monsters === shown) return;
      shown = where + monsters;
      name.textContent = where;
      level.textContent = monsters;
    },
  };
}
