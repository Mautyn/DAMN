import type { Vector } from '@damn/shared';

/** In tiles. About as much as a fast projectile and its target take up. */
const CELL = 4;
/** More than the columns of any map. */
const COLUMNS = 1 << 16;

const cellOf = (value: number) => Math.floor(value / CELL);

/** Objects sorted into squares, so that looking for the ones nearby does not go through all. */
export class Grid<T extends Vector> {
  private readonly cells = new Map<number, T[]>();

  constructor(objects: Iterable<T>) {
    for (const object of objects) {
      const key = cellOf(object.y) * COLUMNS + cellOf(object.x);
      const cell = this.cells.get(key);
      if (cell) cell.push(object);
      else this.cells.set(key, [object]);
    }
  }

  /** Everything within `reach` of the rectangle between two points, and possibly a bit more. */
  between(a: Vector, b: Vector, reach: number | Vector): T[] {
    const { x: reachX, y: reachY } = typeof reach === 'number' ? { x: reach, y: reach } : reach;
    const right = cellOf(Math.max(a.x, b.x) + reachX);
    const bottom = cellOf(Math.max(a.y, b.y) + reachY);
    const found: T[] = [];
    for (let y = cellOf(Math.min(a.y, b.y) - reachY); y <= bottom; y++)
      for (let x = cellOf(Math.min(a.x, b.x) - reachX); x <= right; x++) {
        const cell = this.cells.get(y * COLUMNS + x);
        if (cell) found.push(...cell);
      }
    return found;
  }
}
