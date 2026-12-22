/** Rows in a glyph, which is also the font size at which one font pixel is one art pixel. */
export const FONT_HEIGHT = 12;
/** Rows above the line that the letters stand on. */
const ASCENT = 10;
/** Font units per pixel. */
const UNIT = 100;

/** A glyph is always FONT_HEIGHT rows of `#` (ink) and `.` (empty). */
export type Glyphs = Map<string, string[]>;

/**
 * Format:
 *   // comment
 *   space 3                      width of the space
 *   glyphs 3: A B                glyphs side by side, the first line below is row 3 of 12
 *   .##.  ###.
 *   #..#  #..#
 */
export function parseGlyphs(text: string): Glyphs {
  const glyphs: Glyphs = new Map();
  let block: { chars: string[]; top: number } | null = null;

  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    const fail = (message: string): never => {
      throw new Error(`font.glyphs:${i + 1}: ${message}`);
    };
    const add = (char: string, rows: string[]) => {
      if ([...char].length !== 1) fail(`"${char}" is not one character`);
      if (glyphs.has(char)) fail(`glyph "${char}" already exists`);
      glyphs.set(char, rows);
    };
    if (!line || line.startsWith('//')) return;

    const space = /^space (\d+)$/.exec(line);
    if (space) return add(' ', Array(FONT_HEIGHT).fill('.'.repeat(Number(space[1]))));

    const header = /^glyphs (\d+): (.+)$/.exec(line);
    if (header) {
      block = { chars: (header[2] ?? '').split(/\s+/), top: Number(header[1]) };
      for (const char of block.chars) add(char, []);
      return;
    }
    if (!block) return fail('row before the first "glyphs"');

    const parts = line.split(/\s+/);
    if (parts.length !== block.chars.length)
      fail(`${parts.length} glyphs in the row instead of ${block.chars.length}`);
    block.chars.forEach((char, n) => {
      const part = parts[n] ?? '';
      const rows = glyphs.get(char) ?? [];
      if (!/^[#.]+$/.test(part)) fail(`"${part}" may contain only "#" and "."`);
      if (!rows.length) rows.push(...Array(block?.top ?? 0).fill('.'.repeat(part.length)));
      if (rows[0] && rows[0].length !== part.length)
        fail(`glyph "${char}" is ${part.length} px wide here and ${rows[0].length} px above`);
      if (rows.length === FONT_HEIGHT) fail(`more than ${FONT_HEIGHT} rows`);
      rows.push(part);
    });
  });

  for (const [char, rows] of glyphs) {
    if (!rows.length) throw new Error(`font.glyphs: glyph "${char}" has no rows`);
    const empty = '.'.repeat(rows[0]?.length ?? 0);
    while (rows.length < FONT_HEIGHT) rows.push(empty);
  }
  return glyphs;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Covers the ink with rectangles that do not overlap: runs in a row, merged with equal ones below. */
export function toRects(rows: string[]): Rect[] {
  const rects: Rect[] = [];
  rows.forEach((row, y) => {
    for (const { index: x, 0: run } of row.matchAll(/#+/g)) {
      const above = rects.find((r) => r.x === x && r.w === run.length && r.y + r.h === y);
      if (above) above.h++;
      else rects.push({ x, y, w: run.length, h: 1 });
    }
  });
  return rects;
}

const u16 = (...values: number[]) => {
  const buffer = Buffer.alloc(values.length * 2);
  values.forEach((value, i) => buffer.writeUInt16BE(value & 0xffff, i * 2));
  return buffer;
};
const u32 = (...values: number[]) => {
  const buffer = Buffer.alloc(values.length * 4);
  values.forEach((value, i) => buffer.writeUInt32BE(value >>> 0, i * 4));
  return buffer;
};
const pad = (buffer: Buffer) => Buffer.concat([buffer, Buffer.alloc(-buffer.length & 3)]);

function checksum(buffer: Buffer) {
  const padded = pad(buffer);
  let sum = 0;
  for (let i = 0; i < padded.length; i += 4) sum = (sum + padded.readUInt32BE(i)) >>> 0;
  return sum;
}

/** Draws each rectangle as a clockwise contour of four points. */
function outline(rects: Rect[]) {
  if (!rects.length) return Buffer.alloc(0);
  const points = rects.flatMap(({ x, y, w, h }) => {
    const [left, right] = [x * UNIT, (x + w) * UNIT];
    const [top, bottom] = [(ASCENT - y) * UNIT, (ASCENT - y - h) * UNIT];
    return [
      [left, bottom],
      [left, top],
      [right, top],
      [right, bottom],
    ] as [number, number][];
  });
  const deltas = (axis: 0 | 1) =>
    u16(...points.map((point, i) => point[axis] - (points[i - 1]?.[axis] ?? 0)));
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return pad(
    Buffer.concat([
      u16(rects.length, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)),
      u16(...rects.map((_, i) => i * 4 + 3)),
      u16(0), // no hinting instructions
      Buffer.alloc(points.length, 1), // every point is on the curve
      deltas(0),
      deltas(1),
    ]),
  );
}

/** Builds a TrueType font. Browsers check it strictly, so every table here is required. */
export function buildFont(name: string, source: Glyphs): Buffer {
  const chars = [...source].sort(([a], [b]) => (a.codePointAt(0) ?? 0) - (b.codePointAt(0) ?? 0));
  const codes = chars.map(([char]) => char.codePointAt(0) ?? 0);
  if (codes.some((code) => code >= 0xffff)) throw new Error('Only the basic plane is supported');
  // The first glyph stands for characters that the font does not have.
  const missing = Array.from({ length: FONT_HEIGHT }, (_, y) =>
    y < 3 || y > 9 ? '....' : y === 3 || y === 9 ? '####' : '#..#',
  );
  const glyphs = [missing, ...chars.map(([, rows]) => rows)];
  const rects = glyphs.map(toRects);
  const outlines = rects.map(outline);
  const advances = glyphs.map((rows) => ((rows[0]?.length ?? 0) + 1) * UNIT);
  const widest = Math.max(...advances);
  const [ascent, descent] = [ASCENT * UNIT, (ASCENT - FONT_HEIGHT) * UNIT];
  const bounds = [0, descent, widest - UNIT, ascent];

  let offset = 0;
  const loca = u32(0, ...outlines.map(({ length }) => (offset += length)));
  // One segment per character, then the obligatory end marker.
  const segments = codes.length + 1;
  const log = Math.floor(Math.log2(segments));
  const cmap = u16(
    ...[4, 16 + segments * 8, 0, segments * 2],
    ...[2 ** log * 2, log, (segments - 2 ** log) * 2],
    ...[...codes, 0xffff, 0, ...codes, 0xffff],
    ...[...codes.map((code, i) => i + 1 - code), 1],
    ...Array<number>(segments).fill(0),
  );
  const names = [name, 'Regular', name, name, '1.0', name.replaceAll(' ', '')];
  const nameIds = [1, 2, 3, 4, 5, 6];
  let nameOffset = 0;
  const nameRecords = names.map((text, i) => {
    const record = u16(3, 1, 0x409, nameIds[i] ?? 0, text.length * 2, nameOffset);
    nameOffset += text.length * 2;
    return record;
  });

  const tables: Record<string, Buffer> = {
    'OS/2': Buffer.concat([
      u16(4, 500, 400, 5, 0), // version, average width, weight, stretch, embedding allowed
      u16(600, 600, 0, 100, 600, 600, 0, 400, UNIT, 400, 0), // sub- and superscript, strikeout
      Buffer.alloc(10), // panose
      u32(0, 0, 0, 0), // unicode ranges
      Buffer.from('DAMN'),
      u16(0x40 | 0x80, codes[0] ?? 0, codes.at(-1) ?? 0), // regular, use the metrics below
      u16(ascent, descent, 0, ascent, -descent),
      u32(1, 0), // code pages
      u16(5 * UNIT, 7 * UNIT, 0, 32, 1), // height of small letters and of capitals
    ]),
    cmap: Buffer.concat([u16(0, 1, 3, 1), u32(12), cmap]),
    glyf: Buffer.concat(outlines),
    head: Buffer.concat([
      u32(0x00010000, 0x00010000, 0, 0x5f0f3cf5), // the zero is the checksum, filled in below
      u16(0b1011, FONT_HEIGHT * UNIT),
      Buffer.alloc(16), // no dates, so that the same source always gives the same file
      u16(...bounds, 0, FONT_HEIGHT, 2, 1, 0),
    ]),
    hhea: Buffer.concat([
      u32(0x00010000),
      u16(ascent, descent, 0, widest, 0, 0, widest - UNIT, 1, 0, 0),
      u16(0, 0, 0, 0, 0, glyphs.length),
    ]),
    hmtx: u16(
      ...advances.flatMap((advance, i) => [
        advance,
        Math.min(...(rects[i]?.length ? rects[i] : [{ x: 0 }]).map(({ x }) => x)) * UNIT,
      ]),
    ),
    loca,
    maxp: Buffer.concat([
      u32(0x00010000),
      u16(glyphs.length, 4 * Math.max(...rects.map((r) => r.length))),
      u16(Math.max(...rects.map((r) => r.length)), 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0),
    ]),
    name: Buffer.concat([
      u16(0, names.length, 6 + names.length * 12),
      ...nameRecords,
      ...names.map((text) => u16(...[...text].map((char) => char.charCodeAt(0)))),
    ]),
    post: u32(0x00030000, 0, ((-UNIT & 0xffff) << 16) | UNIT, 0, 0, 0, 0, 0),
  };

  const entries = Object.entries(tables);
  const power = Math.floor(Math.log2(entries.length));
  const header = [
    u32(0x00010000),
    u16(entries.length, 2 ** power * 16, power, (entries.length - 2 ** power) * 16),
  ];
  let position = 12 + entries.length * 16;
  let headPosition = 0;
  for (const [tag, table] of entries) {
    if (tag === 'head') headPosition = position;
    header.push(Buffer.from(tag), u32(checksum(table), position, table.length));
    position += pad(table).length;
  }
  const file = Buffer.concat([...header, ...entries.map(([, table]) => pad(table))]);
  file.writeUInt32BE((0xb1b0afba - checksum(file)) >>> 0, headPosition + 8);
  return file;
}
