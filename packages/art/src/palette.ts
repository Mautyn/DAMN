/**
 * The whole game uses only these 32 colours. In .sprite files a colour is one character:
 * 0–9, a–v, and a dot means transparent.
 */
export const PALETTE = {
  '0': '#120e1a', // outline
  '1': '#2a2438', // shadow
  '2': '#453f5c', // dark stone
  '3': '#6b6a86', // stone
  '4': '#9a9db3', // light stone, steel
  '5': '#cfd3de', // steel shine
  '6': '#f7f3e3', // white
  '7': '#3b1f24', // dark brown
  '8': '#6b3a2e', // brown
  '9': '#9c5f3c', // wood
  a: '#cf9457', // light wood
  b: '#f0c98d', // skin
  c: '#d79a6b', // shaded skin
  d: '#1f3a2e', // dark green
  e: '#2f5f3a', // green
  f: '#4f8a42', // grass
  g: '#86b84e', // light grass
  h: '#c9d86a', // yellow green
  i: '#1c2f52', // navy
  j: '#2b5a8c', // blue
  k: '#3f93c4', // light blue
  l: '#86d3e0', // water, magic
  m: '#5a1f2e', // dark red
  n: '#a32e38', // red
  o: '#d9573c', // brick
  p: '#e98c3a', // orange
  q: '#f4c64a', // gold
  r: '#4b2a63', // dark purple
  s: '#7e479a', // purple
  t: '#b97fc9', // lilac
  u: '#ff2e7e', // RESERVED: monster projectile
  v: '#ffe6f2', // RESERVED: monster projectile core
} as const;

/** Only monster projectiles may use these, so threats are always visible. */
export const RESERVED = 'uv';
export const RESERVED_DIR = 'monster-projectiles/';

/** Allowed sizes by directory. */
export const SIZES: Record<string, string[]> = {
  tiles: ['16x16'],
  characters: ['16x16'],
  monsters: ['16x16', '24x24', '48x48'],
};
