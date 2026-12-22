import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { buildFont, FONT_HEIGHT, parseGlyphs } from './font.js';
import { parseSprite } from './format.js';
import { PALETTE, RESERVED } from './palette.js';

/**
 * Prepares what the HTML interface needs and the atlas cannot give it: the font, and the palette
 * and stretched frames as CSS variables. Runs after build.ts, because it reads the atlas size.
 */
const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const source = (name: string) => readFileSync(path(`../sprites/ui/${name}`), 'utf8');
const out = (name: string) => path(`../../../apps/client/src/generated/${name}`);

const toDataUrl = (rows: string[]) => {
  const png = new PNG({ width: rows[0]?.length ?? 0, height: rows.length });
  [...rows.join('')].forEach((c, i) => {
    if (c === '.') return;
    const rgb = parseInt(PALETTE[c as keyof typeof PALETTE].slice(1), 16);
    png.data.writeUInt32BE(((rgb << 8) | 0xff) >>> 0, i * 4);
  });
  return `url(data:image/png;base64,${PNG.sync.write(png).toString('base64')})`;
};

const variables: [string, string | number][] = [
  ['atlas-width', PNG.sync.read(readFileSync(out('atlas.png'))).width],
  ['font-height', FONT_HEIGHT],
];
for (const [key, color] of Object.entries(PALETTE))
  if (!RESERVED.includes(key)) variables.push([`color-${key}`, color]);
for (const [file, prefix] of [
  ['frame', ''],
  ['slot', 'slot-'],
] as const)
  for (const [name, rows] of parseSprite(`ui/${file}`, source(`${file}.sprite`)).frames)
    variables.push([`art-${prefix}${name.replace(/-0$/, '')}`, toDataUrl(rows)]);

const glyphs = parseGlyphs(source('font.glyphs'));
writeFileSync(out('font.ttf'), buildFont('Well Damn', glyphs));
writeFileSync(
  out('ui.css'),
  `@font-face {
  font-family: 'Well Damn';
  src: url('./font.ttf') format('truetype');
  font-display: block;
}

:root {
${variables.map(([name, value]) => `  --${name}: ${value};\n`).join('')}}
`,
);

console.log(`Interface: ${glyphs.size} glyphs, ${variables.length} CSS variables`);
