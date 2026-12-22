/**
 * The whole game uses only these 32 colours. In .sprite files a colour is one character:
 * 0–9, a–v, and a dot means transparent.
 */
export const PALETTE = {
  '0': '#08070c', // outline
  '1': '#191621', // shadow
  '2': '#2f2b3a', // dark stone
  '3': '#4b4859', // stone
  '4': '#77758a', // light stone, steel
  '5': '#adaebb', // steel shine
  '6': '#e0dac8', // white
  '7': '#25161a', // dark brown
  '8': '#4a2b26', // brown
  '9': '#714a34', // wood
  a: '#9c6e44', // light wood
  b: '#cfa071', // skin
  c: '#a27050', // shaded skin
  d: '#13201d', // dark green
  e: '#20342a', // green
  f: '#324a35', // grass
  g: '#526a3c', // light grass
  h: '#8f9c4c', // yellow green
  i: '#15203a', // navy
  j: '#264763', // blue
  k: '#40748c', // light blue
  l: '#78b6ba', // water, magic
  m: '#420f1a', // dark red
  n: '#881f2a', // red
  o: '#b8452e', // brick
  p: '#d0772b', // orange
  q: '#e0ae3e', // gold
  r: '#311b48', // dark purple
  s: '#5b3479', // purple
  t: '#9863b3', // lilac
  u: '#ff2e6e', // RESERVED: monster projectile
  v: '#ffe6ee', // RESERVED: monster projectile core
} as const;

/** Only monster projectiles may use these, so threats are always visible. */
export const RESERVED = 'uv';
export const RESERVED_DIR = 'monster-projectiles/';

/** Allowed sizes by directory. */
export const SIZES: Record<string, string[]> = {
  tiles: ['16x16'],
  characters: ['16x16'],
  monsters: ['16x16', '24x24', '32x32', '48x48'],
};
