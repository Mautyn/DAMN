import type { Vector } from '@damn/shared';

/** In tiles. */
const CELL = 16;
/** More than the columns of any map. */
const COLUMNS = 1 << 16;

const cellOf = (value: number) => Math.floor(value / CELL);

/**
 * Who is near each part of the map. Most of a large map has nobody around, and what happens there
 * does not have to be computed.
 */
export class Surroundings<T extends Vector> {
  private readonly cells = new Map<number, Set<T>>();

  /** Finds everyone up to `reach` tiles away on each axis, and some who are a bit farther. */
  constructor(objects: Iterable<T>, reach: number) {
    for (const object of objects)
      for (let y = cellOf(object.y - reach); y <= cellOf(object.y + reach); y++)
        for (let x = cellOf(object.x - reach); x <= cellOf(object.x + reach); x++) {
          const key = y * COLUMNS + x;
          const cell = this.cells.get(key);
          if (cell) cell.add(object);
          else this.cells.set(key, new Set([object]));
        }
  }

  /** Everyone near a point, or undefined when nobody is. */
  near({ x, y }: Vector): ReadonlySet<T> | undefined {
    return this.cells.get(cellOf(y) * COLUMNS + cellOf(x));
  }
}
