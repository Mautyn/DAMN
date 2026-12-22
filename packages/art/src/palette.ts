/**
 * Cała gra korzysta tylko z tych 32 kolorów. W plikach .sprite kolor to jeden znak:
 * 0–9, a–v, a kropka oznacza przezroczystość.
 */
export const PALETTE = {
  '0': '#120e1a', // obrys
  '1': '#2a2438', // cień
  '2': '#453f5c', // ciemny kamień
  '3': '#6b6a86', // kamień
  '4': '#9a9db3', // jasny kamień, stal
  '5': '#cfd3de', // połysk stali
  '6': '#f7f3e3', // biel
  '7': '#3b1f24', // ciemny brąz
  '8': '#6b3a2e', // brąz
  '9': '#9c5f3c', // drewno
  a: '#cf9457', // jasne drewno
  b: '#f0c98d', // skóra
  c: '#d79a6b', // skóra w cieniu
  d: '#1f3a2e', // ciemna zieleń
  e: '#2f5f3a', // zieleń
  f: '#4f8a42', // trawa
  g: '#86b84e', // jasna trawa
  h: '#c9d86a', // żółta zieleń
  i: '#1c2f52', // granat
  j: '#2b5a8c', // błękit
  k: '#3f93c4', // jasny błękit
  l: '#86d3e0', // woda, magia
  m: '#5a1f2e', // ciemna czerwień
  n: '#a32e38', // czerwień
  o: '#d9573c', // cegła
  p: '#e98c3a', // pomarańcz
  q: '#f4c64a', // złoto
  r: '#4b2a63', // ciemny fiolet
  s: '#7e479a', // fiolet
  t: '#b97fc9', // lila
  u: '#ff2e7e', // ZAREZERWOWANY: pocisk potwora
  v: '#ffe6f2', // ZAREZERWOWANY: środek pocisku potwora
} as const;

/** Tylko pociski potworów mogą ich używać, dzięki czemu zawsze widać zagrożenie. */
export const RESERVED = 'uv';
export const RESERVED_DIR = 'pociski-potworow/';

/** Dozwolone rozmiary według katalogu. */
export const SIZES: Record<string, string[]> = {
  kafle: ['16x16'],
  postacie: ['16x16'],
  potwory: ['16x16', '24x24', '48x48'],
};
