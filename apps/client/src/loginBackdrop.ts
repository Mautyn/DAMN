import type { Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import type { layOutLogin } from './loginLayout.js';
import { threshold } from './night.js';
import { Picture, type Colour } from './picture.js';
import { hash } from './startScene.js';

/** From the palette. */
export const COLOURS = {
  outline: [8, 7, 12],
  shadow: [25, 22, 33],
  lightStone: [119, 117, 138],
  steel: [173, 174, 187],
  white: [224, 218, 200],
  darkGreen: [19, 32, 29],
  green: [32, 52, 42],
  grass: [50, 74, 53],
  navy: [21, 32, 58],
  orange: [208, 119, 43],
  gold: [224, 174, 62],
  darkPurple: [49, 27, 72],
  purple: [91, 52, 121],
  lilac: [152, 99, 179],
} as const satisfies Record<string, Colour>;

/** Where the well stands in the scene as it is composed. The hills and houses are around it. */
const WELL_X = 118;
const HORIZON = 182;
/** The colours of the sky and where each one is pure. */
const SKY = [
  [0, COLOURS.outline],
  [30, COLOURS.navy],
  [95, COLOURS.darkPurple],
  [150, COLOURS.purple],
  [HORIZON, COLOURS.lilac],
] as const;
const STARS = [COLOURS.lightStone, COLOURS.steel, COLOURS.steel, COLOURS.white];
/** One pixel in this many is a star, above the lilac part of the sky. */
const STAR_RARITY = 640;
const STARS_BOTTOM = 120;
const MOON_RADIUS = 50;
const CRATERS = [
  [-30, -14, 15],
  [-8, 20, 20],
  [14, -28, 11],
  [24, 6, 16],
  [-34, 12, 8],
  [4, -6, 7],
] as const;
/** From the well. The chapel stands where there is room for it. */
const HOUSES = [
  ['cottage', -300],
  ['inn', -230],
  ['cottage', -160],
  ['inn', -74],
  ['cottage', 38],
  ['chapel', 0],
  ['cottage', 144],
  ['cottage', 212],
  ['inn', 282],
  ['cottage', 338],
  ['cottage', 410],
  ['inn', 480],
] as const;
/** The top of the chimney, from the bottom middle of the house. */
const CHIMNEYS = { cottage: [13, -42], inn: [29, -72] } as const;
/** Half of the bell tower of the chapel, which hides what is behind it. */
const TOWER = 20;

type Layout = ReturnType<typeof layOutLogin>;
type Waves = readonly (readonly [height: number, length: number, shift: number])[];

/** The top of a range of hills, `x` from the well. */
const hills = (base: number, waves: Waves) => (x: number) =>
  waves.reduce(
    (y, [height, length, shift]) => y + height * Math.sin((x + WELL_X) / length + shift),
    base,
  );
const farHills = hills(182, [
  [9, 31, 0],
  [4, 11, 2],
]);
const forest = hills(200, [
  [6, 40, 1],
  [2, 9, 0],
]);
const village = hills(219, [
  [7, 60, 2.6],
  [1, 13, 0],
]);
const meadow = hills(240, [
  [4, 70, 0],
  [1.5, 17, 1],
]);

/** The height of the ground the well and the heroes stand on, `x` from the well. */
export const groundAt = (x: number) => Math.floor(meadow(x));

/** The sky with the moon and the farthest hills, which the Bies stands in front of. */
export function paintSky(width: number, height: number, { centre, down, moon }: Layout) {
  const picture = new Picture(width, height);
  const horizon = HORIZON + down;
  for (let y = 0; y < height; y++) {
    // The whole sky fits above the hills, however low the screen is.
    const depth = (y / horizon) * HORIZON;
    const next = SKY.findIndex(([start]) => start > depth);
    const [start, from] = SKY.at(next < 0 ? -1 : next - 1) ?? SKY[0];
    const [end, to] = SKY.at(next) ?? SKY[0];
    const part = next < 0 ? 0 : (depth - start) / (end - start);
    for (let x = 0; x < width; x++) {
      const noise = hash(x - centre, y);
      const isStar = depth < STARS_BOTTOM && noise % STAR_RARITY === 0;
      const star = STARS[(noise >>> 16) % STARS.length] ?? COLOURS.white;
      picture.dot(x, y, isStar ? star : part > threshold(x, y) ? to : from);
    }
  }
  paintMoon(picture, centre, moon);
  paintHills(picture, centre, down, farHills, COLOURS.darkPurple);
  return picture;
}

function paintMoon(picture: Picture, x: number, y: number) {
  picture.glow({ x, y, radius: MOON_RADIUS + 2, fade: 50 }, COLOURS.lilac, 0.3);
  for (let dy = -MOON_RADIUS; dy <= MOON_RADIUS; dy++)
    for (let dx = -MOON_RADIUS; dx <= MOON_RADIUS; dx++) {
      if (Math.hypot(dx, dy) > MOON_RADIUS) continue;
      // Lit from the top left, like everything else.
      const shade = Math.hypot(dx + 16, dy + 14) / 58 + threshold(x + dx, y + dy) / 4;
      picture.dot(x + dx, y + dy, shade > 1 ? COLOURS.steel : COLOURS.white);
    }
  for (const [dx, dy, size] of CRATERS) {
    picture.ellipse(x + dx, y + dy, size, size * 0.8, COLOURS.lightStone);
    picture.ellipse(x + dx + 1, y + dy + 1, size - 1, size * 0.8 - 1, COLOURS.steel);
  }
}

/** Fills everything below the hills. */
function paintHills(
  picture: Picture,
  centre: number,
  down: number,
  top: (x: number) => number,
  colour: Colour,
  edge = colour,
) {
  for (let x = 0; x < picture.width; x++) {
    const start = Math.floor(top(x - centre)) + down;
    for (let y = start; y < picture.height; y++) picture.dot(x, y, y === start ? edge : colour);
  }
}

/** The forest, the village and the meadow, which hide the feet of the Bies. */
export function paintLand(
  width: number,
  height: number,
  { centre, down, chapel }: Layout,
  frames: (name: AnimationName) => Texture[],
) {
  const picture = new Picture(width, height);
  const load = (name: AnimationName) => Picture.of(frames(name)[0] as Texture);
  /** The top of each chimney. */
  const chimneys: { x: number; y: number }[] = [];

  paintHills(picture, centre, down, forest, COLOURS.navy);
  const spruce = load('objects/spruce/idle');
  const deadTree = load('objects/dead-tree/idle');
  // Counted from the well, so that a resize moves the trees without changing them.
  for (let i = -Math.ceil(centre / 9) - 2; i * 9 < width - centre + 18; i++) {
    const x = i * 9 + (hash(i, 2) % 5);
    const y = Math.floor(forest(x)) + 12 + (hash(i, 3) % 6);
    const tree = hash(i, 1) % 3 ? spruce : deadTree;
    picture.stamp(tree, centre + x, y + down, () => COLOURS.navy);
  }

  paintHills(picture, centre, down, village, COLOURS.darkGreen);
  const houses = {
    cottage: load('objects/cottage/idle'),
    inn: load('objects/inn/idle'),
    chapel: load('objects/chapel/idle'),
  };
  for (const [kind, place] of HOUSES) {
    const x = kind === 'chapel' ? chapel : place;
    const y = Math.floor(village(x)) + down;
    picture.stamp(houses[kind], centre + x, y + 8, atNight);
    picture.glow({ x: centre + x, y: y - 8, radius: 3, fade: 24 }, COLOURS.orange, 0.25);
    if (kind === 'chapel') continue;
    const [dx, dy] = CHIMNEYS[kind];
    if (Math.abs(x + dx - chapel) >= TOWER) chimneys.push({ x: centre + x + dx, y: y + dy });
  }

  paintHills(picture, centre, down, meadow, COLOURS.green, COLOURS.grass);
  for (let x = 0; x < width; x++) {
    const y = groundAt(x - centre) + down;
    if (hash(x - centre, 9) % 5 === 0)
      for (const dy of [1, 2]) picture.dot(x, y - dy, COLOURS.grass);
    if (hash(x - centre, 11) % 23 === 0)
      picture.dot(x, y + 6 + (hash(x - centre, 3) % 16), COLOURS.grass);
  }
  const well = { x: centre, y: groundAt(0) + down - 34, radius: 14, fade: 64 };
  picture.glow(well, COLOURS.lilac, 0.5);
  return { picture, chimneys };
}

/** Half as bright, except for the lit windows. */
function atNight(colour: Colour): Colour {
  const isLit = [COLOURS.orange, COLOURS.gold].some((lit) =>
    lit.every((part, i) => part === colour[i]),
  );
  if (isLit) return colour;
  const [r, g, b] = COLOURS.navy;
  return [(colour[0] + r) / 2, (colour[1] + g) / 2, (colour[2] + b) / 2];
}
