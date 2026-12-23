import { brightness, type PALETTE } from './palette.js';

type Colour = keyof typeof PALETTE;
type Point = readonly [x: number, y: number];
type Shades = readonly [light: Colour, dark: Colour];

/** What a weapon of one tier is made of, and what is added to it. */
interface Material {
  /** The blade, or whatever does the hitting. */
  blade: readonly [light: Colour, middle: Colour, dark: Colour];
  /** The guard, the binding and other small metal parts. */
  fitting: Shades;
  grip: Shades;
  string: Colour;
  /** Single pixels along the middle of the blade. */
  inlay?: { colour: Colour; every: number };
  /** Pieces missing from the edge of the blade. */
  chipped?: boolean;
  /** Points that stick out of the blade and change its outline. */
  spikes?: { colour: Colour; count: number };
  /** Drops running down from the blade. */
  drops?: Colour;
  /** A dim light around the blade. */
  glow?: Colour;
  /** Sparks floating around the blade. */
  sparks?: { colour: Colour; count: number; rise?: boolean };
}

/** From tier 0. They follow the names of the tiers, and similar colours are far apart. */
export const MATERIALS: readonly Material[] = [
  // Worn: rust
  { blade: ['4', 'c', '9'], fitting: ['9', '8'], grip: ['9', '8'], string: '5', chipped: true },
  // Plain: iron
  { blade: ['5', '4', '3'], fitting: ['4', '3'], grip: ['a', '9'], string: '6' },
  // Sturdy: green bronze with rivets
  {
    blade: ['h', 'g', 'f'],
    fitting: ['b', 'a'],
    grip: ['9', '8'],
    string: 'b',
    inlay: { colour: 'b', every: 6 },
  },
  // Fine: steel and gold
  { blade: ['6', '5', '4'], fitting: ['q', 'p'], grip: ['9', '8'], string: 'p' },
  // Blessed: ivory with a golden edge and studs
  {
    blade: ['6', '6', 'q'],
    fitting: ['q', 'p'],
    grip: ['b', 'a'],
    string: '6',
    inlay: { colour: 'q', every: 4 },
  },
  // Runed: blue with shining runes
  {
    blade: ['k', 'j', 'i'],
    fitting: ['5', '4'],
    grip: ['3', '2'],
    string: 'l',
    inlay: { colour: 'l', every: 4 },
  },
  // Cursed: purple with green eyes
  {
    blade: ['t', 's', 'r'],
    fitting: ['3', '2'],
    grip: ['3', '2'],
    string: 'h',
    inlay: { colour: 'h', every: 6 },
    spikes: { colour: 't', count: 3 },
  },
  // Moonlit: pale blue among stars
  {
    blade: ['6', 'l', 'k'],
    fitting: ['6', '5'],
    grip: ['k', 'j'],
    string: 'l',
    spikes: { colour: '6', count: 3 },
    sparks: { colour: '6', count: 3 },
  },
  // Silvered: silver with a navy edge
  {
    blade: ['6', '5', 'j'],
    fitting: ['k', 'j'],
    grip: ['j', 'i'],
    string: 'k',
    spikes: { colour: '5', count: 3 },
  },
  // Bloodied: red and dripping
  {
    blade: ['o', 'n', 'm'],
    fitting: ['5', '4'],
    grip: ['8', '7'],
    string: 'o',
    spikes: { colour: 'o', count: 3 },
    drops: 'n',
  },
  // Hallowed: pale amber in golden light
  {
    blade: ['6', 'b', 'a'],
    fitting: ['q', 'p'],
    grip: ['6', '5'],
    string: 'q',
    spikes: { colour: '6', count: 3 },
    sparks: { colour: 'q', count: 3 },
  },
  // Dread: black with red cracks
  {
    blade: ['4', '3', '2'],
    fitting: ['n', 'm'],
    grip: ['2', '1'],
    string: 'n',
    inlay: { colour: 'n', every: 4 },
    spikes: { colour: 'n', count: 5 },
    glow: 'm',
  },
  // Nightborn: purple with stars in it
  {
    blade: ['t', 's', 'r'],
    fitting: ['6', '5'],
    grip: ['j', 'i'],
    string: 't',
    inlay: { colour: '6', every: 4 },
    spikes: { colour: 't', count: 5 },
    glow: 'r',
    sparks: { colour: 't', count: 4 },
  },
  // Wyrmforged: fire
  {
    blade: ['q', 'p', 'o'],
    fitting: ['3', '2'],
    grip: ['n', 'm'],
    string: 'q',
    spikes: { colour: 'p', count: 5 },
    glow: 'm',
    sparks: { colour: 'p', count: 4, rise: true },
  },
  // Kingly: gold with rubies and a purple grip
  {
    blade: ['6', 'q', 'p'],
    fitting: ['n', 'm'],
    grip: ['t', 's'],
    string: 'q',
    inlay: { colour: 'n', every: 4 },
    spikes: { colour: 'q', count: 5 },
    glow: '9',
  },
  // Deathless: ghost light
  {
    blade: ['6', 'l', 'h'],
    fitting: ['3', '2'],
    grip: ['g', 'f'],
    string: 'h',
    inlay: { colour: 'e', every: 6 },
    spikes: { colour: 'l', count: 5 },
    glow: 'f',
    sparks: { colour: 'l', count: 4 },
  },
];

const OUTLINE: Colour = '0';
const SIDES: readonly Point[] = [
  [0, -1],
  [-1, 0],
  [1, 0],
  [0, 1],
];
/** Spikes and sparks keep at least this distance, squared, from others of their kind. */
const SPIKE_SPACING = 9;
const SPARK_SPACING = 8;
/** How far the glow and the sparks may be from the blade, in steps. */
const GLOW_REACH = 3;
const SPARK_REACH = [2, 5] as const;
/** Drops start in every third column of the blade. */
const DROP_SPACING = 3;

const distance = ([ax, ay]: Point, [bx, by]: Point) => (ax - bx) ** 2 + (ay - by) ** 2;
const steps = ([ax, ay]: Point, [bx, by]: Point) => Math.abs(ax - bx) + Math.abs(ay - by);
const around = ([x, y]: Point): Point[] => SIDES.map(([dx, dy]) => [x + dx, y + dy]);

/** The point with the highest score, the first one when several have it. */
const best = (points: Point[], score: (point: Point) => number) =>
  points.reduce<Point | undefined>(
    (top, point) => (top && score(top) >= score(point) ? top : point),
    undefined,
  );

/** Picks up to `count` points one by one, each as far from the others as possible. */
function spread(
  points: Point[],
  { first, count, spacing }: { first: (point: Point) => number; count: number; spacing: number },
): Point[] {
  const picked: Point[] = [];
  const nearest = (point: Point) => Math.min(...picked.map((other) => distance(point, other)));
  while (picked.length < count) {
    const next = best(points, picked.length ? nearest : first);
    if (!next || nearest(next) < spacing) break;
    picked.push(next);
  }
  return picked;
}

/**
 * Makes a weapon of the material of its tier. `parts` marks what each pixel belongs to: `b` blade,
 * `f` fitting, `g` grip and `s` string. All others stay as they are drawn, so that a model keeps
 * its own character.
 */
export function forge(rows: string[], parts: string[], tier: number): string[] {
  const material = MATERIALS[tier];
  if (!material) return rows;
  const picture = rows.map((row) => [...row]);
  const all = rows.flatMap((row, y) => [...row].map((_, x): Point => [x, y]));
  const drawn = ([x, y]: Point) => rows[y]?.[x];
  const now = ([x, y]: Point) => picture[y]?.[x];
  const partAt = ([x, y]: Point) => parts[y]?.[x];
  const put = ([x, y]: Point, colour: string) => {
    const row = picture[y];
    if (row?.[x] !== undefined) row[x] = colour;
  };
  const pointsOf = (part: string) => all.filter((point) => partAt(point) === part);

  const blade = pointsOf('b');
  const grip = pointsOf('g');
  const toBlade = (point: Point) => Math.min(...blade.map((other) => steps(point, other)));

  const paintBlade = () => {
    const levels = blade.map((point) => brightness(drawn(point) ?? ''));
    const [low, high] = [Math.min(...levels), Math.max(...levels)];
    // A small highlight on a flat blade says little about its shape.
    const isShaded = new Set(levels).size > 2;
    const hasHighlight = levels.filter((level) => level === high).length < levels.length / 4;
    blade.forEach((point, i) => {
      const [above, left, right, below] = around(point).map((side) => partAt(side) !== 'b');
      const lit = Number(above || left) - Number(below || right);
      const level = high > low ? ((levels[i] ?? low) - low) / (high - low) : 0;
      const isLight = isShaded ? level > 0.75 : hasHighlight && level === 1;
      const isDark = isShaded && level <= 0.3;
      put(point, material.blade[isLight ? 0 : isDark ? 2 : lit > 0 ? 0 : lit < 0 ? 2 : 1]);
    });
  };
  const paintPart = (part: string, [light, dark]: Shades) => {
    const points = pointsOf(part);
    const levels = points.map((point) => brightness(drawn(point) ?? ''));
    const [low, high] = [Math.min(...levels), Math.max(...levels)];
    points.forEach((point, i) => {
      // A part in one colour gets a dark pixel now and then, like the turns of a cord.
      const isLight =
        high > low ? (levels[i] ?? low) > (low + high) / 2 : (point[0] + point[1]) % 4 < 3;
      put(point, isLight ? light : dark);
    });
  };
  paintBlade();
  paintPart('f', material.fitting);
  paintPart('g', material.grip);
  pointsOf('s').forEach((point) => put(point, material.string));

  const { inlay, chipped, spikes, drops, glow, sparks } = material;
  if (inlay) {
    const middle = blade.filter(([x, y]) =>
      // On a thin blade the middle is where both sides are equally near.
      SIDES.every(
        ([dx, dy]) => (partAt([x + dx, y + dy]) === 'b') === (partAt([x - dx, y - dy]) === 'b'),
      ),
    );
    // Most blades point to the top right, so this counts the pixels from the first one down.
    const along = ([x, y]: Point) => y - x;
    const start = Math.min(...middle.map(along));
    middle
      .filter((point) => (along(point) - start) % inlay.every === 0)
      .forEach((point) => put(point, inlay.colour));
  }

  /** Where the outline of the blade has room to grow outwards. */
  const edge = all.filter(
    (point) =>
      drawn(point) === OUTLINE &&
      around(point).every((side) => drawn(side) !== undefined) &&
      around(point).some(
        ([x, y]) => partAt([x, y]) === 'b' && drawn([2 * point[0] - x, 2 * point[1] - y]) === '.',
      ),
  );
  const fromGrip = (point: Point) => Math.min(...grip.map((other) => distance(point, other)));
  const spots = (count: number) =>
    spread(edge, {
      first: (point) => (grip.length ? fromGrip(point) : -point[1]),
      count,
      spacing: SPIKE_SPACING,
    });
  if (chipped)
    // The first spot is the tip, which stays.
    for (const spot of spots(3).slice(1)) {
      const chip = around(spot).find((side) => partAt(side) === 'b');
      if (!chip) continue;
      put(spot, '.');
      put(chip, OUTLINE);
    }
  for (const spot of spikes ? spots(spikes.count) : []) {
    put(spot, spikes?.colour ?? OUTLINE);
    for (const side of around(spot)) if (now(side) === '.') put(side, OUTLINE);
  }

  if (drops) {
    const columns = [...new Set(blade.map(([x]) => x))].sort((a, b) => a - b);
    let isLong = true;
    columns.forEach((x, i) => {
      if (i % DROP_SPACING !== 1) return;
      const bottom = Math.max(...blade.filter((point) => point[0] === x).map(([, y]) => y));
      const below = (by: number): Point => [x, bottom + by];
      if (now(below(1)) !== OUTLINE || now(below(2)) !== '.') return;
      put(below(1), drops);
      put(below(2), isLong ? drops : OUTLINE);
      if (isLong && now(below(3)) === '.') put(below(3), OUTLINE);
      isLong = !isLong;
    });
  }

  if (glow)
    all
      .filter(
        (point) =>
          now(point) === '.' &&
          toBlade(point) <= GLOW_REACH &&
          around(point).some((side) => now(side) === OUTLINE),
      )
      .forEach((point) => put(point, glow));
  if (sparks) {
    const [nearest, farthest] = SPARK_REACH;
    const free = all.filter(
      (point) =>
        now(point) === '.' &&
        toBlade(point) >= nearest &&
        toBlade(point) <= farthest &&
        !around(point).some((side) => drawn(side) === undefined),
    );
    const centre: Point = [rows.length / 2, rows.length / 2];
    spread(free, {
      first: (point) => (sparks.rise ? -point[1] : distance(point, centre)),
      count: sparks.count,
      spacing: SPARK_SPACING,
    }).forEach((point) => put(point, sparks.colour));
  }
  return picture.map((row) => row.join(''));
}
