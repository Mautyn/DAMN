import { PALETTE, RESERVED, RESERVED_DIR, SIZES } from './palette.js';

export interface Sprite {
  id: string;
  width: number;
  height: number;
  /** Nazwa klatki to `animacja-numer`, a wiersz to znaki palety. */
  frames: Map<string, string[]>;
}

/**
 * Format:
 *   # komentarz
 *   size 16 16
 *   frame idle-0
 *   ...16 wierszy...
 *   frame idle-1 from idle-0     kopia klatki
 *   13: ..00..                   podmiana wiersza 13 (liczone od 0)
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
      fail(line, `klatka ${current.name} ma ${current.rows.length} wierszy zamiast ${height}`);
  };
  const checkRow = (row: string, line: number) => {
    if (row.length !== width) fail(line, `wiersz ma ${row.length} znaków zamiast ${width}`);
    for (const c of row) {
      if (c === '.') continue;
      if (!(c in PALETTE)) fail(line, `kolor „${c}” spoza palety`);
      if (RESERVED.includes(c) && !id.startsWith(RESERVED_DIR))
        fail(line, `kolor „${c}” jest zarezerwowany dla pocisków potworów`);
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
      if (width) fail(n, 'rozmiar podano dwa razy');
      width = Number(size[1]);
      height = Number(size[2]);
      const allowed = SIZES[id.split('/')[0] ?? ''];
      if (allowed && !allowed.includes(`${width}x${height}`))
        fail(n, `rozmiar ${width}x${height} niedozwolony, możliwe: ${allowed.join(', ')}`);
      return;
    }
    if (!width) fail(n, 'plik musi zaczynać się od „size”');

    const frame = /^frame ([a-z][a-z-]*-\d+)(?: from (\S+))?$/.exec(line);
    if (frame) {
      finish(n);
      const [, name = '', from] = frame;
      if (frames.has(name)) fail(n, `klatka ${name} już istnieje`);
      const source = from ? frames.get(from) : [];
      if (!source) return fail(n, `brak klatki ${from}`);
      current = { name, rows: [...source], copied: !!from };
      frames.set(name, current.rows);
      return;
    }
    if (!current) return fail(n, 'wiersz przed pierwszą klatką');

    const patch = /^(\d+): (\S+)$/.exec(line);
    if (patch) {
      const row = Number(patch[1]);
      if (row >= current.rows.length) fail(n, `nie ma wiersza ${row}`);
      current.rows[row] = checkRow(patch[2] ?? '', n);
      return;
    }
    if (current.copied) fail(n, 'w kopii klatki podaj numer wiersza, np. „13: ....”');
    current.rows.push(checkRow(line, n));
  });
  finish(lines.length);
  if (!frames.size) fail(lines.length, 'brak klatek');
  return { id, width, height, frames };
}

export interface Placement {
  x: number;
  y: number;
}

/** Układa prostokąty w rzędach, od najwyższych, z 1 px odstępu przeciw przeciekaniu kolorów. */
export function pack<T extends { w: number; h: number }>(rects: T[], width: number) {
  const placed: (T & Placement)[] = [];
  let x = 1;
  let y = 1;
  let rowHeight = 0;
  for (const rect of rects.toSorted((a, b) => b.h - a.h)) {
    const { w, h } = rect;
    if (w + 2 > width) throw new Error(`Grafika o szerokości ${w} nie mieści się w atlasie`);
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
