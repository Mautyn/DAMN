import type { Vector } from '@damn/shared';

/** In tiles. About as much as a fast projectile and its target take up. */
const CELL = 4;

/** Objects sorted into squares, so that looking for the ones nearby does not go through all. */
export class Grid<T extends Vector> {
  private readonly cells = new Map<string, T[]>();

  constructor(objects: Iterable<T>) {
    for (const object of objects) {
      const key = `${Math.floor(object.x / CELL)},${Math.floor(object.y / CELL)}`;
      const cell = this.cells.get(key);
      if (cell) cell.push(object);
      else this.cells.set(key, [object]);
    }
  }

  /** Everything within `reach` of the rectangle between two points, and possibly a bit more. */
  between(a: Vector, b: Vector, reach: number): T[] {
    const first = (p: number, q: number) => Math.floor((Math.min(p, q) - reach) / CELL);
    const last = (p: number, q: number) => Math.floor((Math.max(p, q) + reach) / CELL);
    const found: T[] = [];
    for (let y = first(a.y, b.y); y <= last(a.y, b.y); y++)
      for (let x = first(a.x, b.x); x <= last(a.x, b.x); x++)
        found.push(...(this.cells.get(`${x},${y}`) ?? []));
    return found;
  }
}
