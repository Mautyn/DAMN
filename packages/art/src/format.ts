import { PALETTE, RESERVED, RESERVED_DIR, SIZES } from './palette.js';

export interface Sprite {
  id: string;
  width: number;
  height: number;
  /** A frame name is `animation-number`, a row is palette characters. */
  frames: Map<string, string[]>;
}

/**
 * Format:
 *   # comment
 *   size 16 16
 *   frame idle-0
 *   ...16 rows...
 *   frame idle-1 from idle-0     copy of a frame
 *   13: ..00..                   replaces row 13 (counted from 0)
 */
export function parseSprite(id: string, text: string): Sprite {
  let width = 0;
  let height = 0;
  const frames = new Map<string, string[]>();
  let current: { name: string; rows: string[]; copied: boolean } | null = null;

  const fail = (line: number, message: string): never => {
    throw new Error(`${id}.sprite:${line}: ${message}`);
  };
  const finish = (line: number) => {
    if (current && current.rows.length !== height)
      fail(line, `frame ${current.name} has ${current.rows.length} rows instead of ${height}`);
  };
  const checkRow = (row: string, line: number) => {
    if (row.length !== width) fail(line, `row has ${row.length} characters instead of ${width}`);
    for (const c of row) {
      if (c === '.') continue;
      if (!(c in PALETTE)) fail(line, `colour "${c}" is not in the palette`);
      if (RESERVED.includes(c) && !id.startsWith(RESERVED_DIR))
        fail(line, `colour "${c}" is reserved for monster projectiles`);
    }
    return row;
  };

  const lines = text.split(/\r?\n/);
  lines.forEach((raw, i) => {
    const n = i + 1;
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;

    const size = /^size (\d+) (\d+)$/.exec(line);
    if (size) {
      if (width) fail(n, 'size given twice');
      width = Number(size[1]);
      height = Number(size[2]);
      const allowed = SIZES[id.split('/')[0] ?? ''];
      if (allowed && !allowed.includes(`${width}x${height}`))
        fail(n, `size ${width}x${height} not allowed, use one of: ${allowed.join(', ')}`);
      return;
    }
    if (!width) fail(n, 'the file must start with "size"');

    const frame = /^frame ([a-z][a-z-]*-\d+)(?: from (\S+))?$/.exec(line);
    if (frame) {
      finish(n);
      const [, name = '', from] = frame;
      if (frames.has(name)) fail(n, `frame ${name} already exists`);
      const source = from ? frames.get(from) : [];
      if (!source) return fail(n, `no frame ${from}`);
      current = { name, rows: [...source], copied: !!from };
      frames.set(name, current.rows);
      return;
    }
    if (!current) return fail(n, 'row before the first frame');

    const patch = /^(\d+): (\S+)$/.exec(line);
    if (patch) {
      const row = Number(patch[1]);
      if (row >= current.rows.length) fail(n, `there is no row ${row}`);
      current.rows[row] = checkRow(patch[2] ?? '', n);
      return;
    }
    if (current.copied) fail(n, 'in a copied frame give the row number, e.g. "13: ...."');
    current.rows.push(checkRow(line, n));
  });
  finish(lines.length);
  if (!frames.size) fail(lines.length, 'no frames');
  return { id, width, height, frames };
}

export interface Placement {
  x: number;
  y: number;
}

/** Packs rectangles into rows, tallest first, with 1 px gaps to prevent colour bleeding. */
export function pack<T extends { w: number; h: number }>(rects: T[], width: number) {
  const placed: (T & Placement)[] = [];
  let x = 1;
  let y = 1;
  let rowHeight = 0;
  for (const rect of rects.toSorted((a, b) => b.h - a.h)) {
    const { w, h } = rect;
    if (w + 2 > width) throw new Error(`A sprite ${w} px wide does not fit in the atlas`);
    if (x + w + 1 > width) {
      x = 1;
      y += rowHeight + 1;
      rowHeight = 0;
    }
    placed.push({ ...rect, x, y });
    x += w + 1;
    rowHeight = Math.max(rowHeight, h);
  }
  return { placed, height: y + rowHeight + 1 };
}
