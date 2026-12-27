import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { pack, parseSprite } from './format.js';
import { PALETTE } from './palette.js';
import { withTiers } from './tiers.js';

const ATLAS_WIDTH = 1024;
const PREVIEW_SCALE = 4;
const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const source = path('../sprites');
const out = path('../../../apps/client/src/generated');

const sprites = readdirSync(source, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.sprite'))
  .map((f) => f.replaceAll('\\', '/'))
  .sort()
  .map((f) => parseSprite(f.slice(0, -'.sprite'.length), readFileSync(join(source, f), 'utf8')));

const frames = sprites.flatMap((s) =>
  [...withTiers(s)].map(([name, rows]) => ({
    key: `${s.id}/${name}`,
    rows,
    w: s.width,
    h: s.height,
  })),
);
const clamp = (at: number, size: number) => Math.min(size - 1, Math.max(0, at));
const { placed, height } = pack(frames, ATLAS_WIDTH);

const png = new PNG({ width: ATLAS_WIDTH, height });
const sheet = {
  frames: {} as Record<string, { frame: { x: number; y: number; w: number; h: number } }>,
  animations: {} as Record<string, string[]>,
  meta: { scale: '1' },
};
// Frame order must come from the source, not from the atlas layout.
for (const { key } of frames) (sheet.animations[key.replace(/-\d+$/, '')] ??= []).push(key);
placed.forEach(({ key, rows, w, h, x, y }) => {
  sheet.frames[key] = { frame: { x, y, w, h } };
  // The graphics card may miss the edge of a picture by a hair. For a tile, which has others right
  // next to it, that would be a dark line across the ground, so its edge goes on for one more pixel.
  const border = key.startsWith('tiles/') ? 1 : 0;
  for (let dy = -border; dy < h + border; dy++)
    for (let dx = -border; dx < w + border; dx++) {
      const c = rows[clamp(dy, h)]?.[clamp(dx, w)] ?? '.';
      if (c === '.') continue;
      const rgb = parseInt(PALETTE[c as keyof typeof PALETTE].slice(1), 16);
      png.data.writeUInt32BE(((rgb << 8) | 0xff) >>> 0, ((y + dy) * ATLAS_WIDTH + x + dx) * 4);
    }
});

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'atlas.png'), PNG.sync.write(png));
writeFileSync(join(out, 'atlas.json'), JSON.stringify(sheet));

const preview = new PNG({ width: ATLAS_WIDTH * PREVIEW_SCALE, height: height * PREVIEW_SCALE });
for (let y = 0; y < preview.height; y++)
  for (let x = 0; x < preview.width; x++) {
    const from = (Math.floor(y / PREVIEW_SCALE) * ATLAS_WIDTH + Math.floor(x / PREVIEW_SCALE)) * 4;
    const pixel = png.data.readUInt32BE(from) || 0x324a35ff; // background: grass colour
    preview.data.writeUInt32BE(pixel, (y * preview.width + x) * 4);
  }
writeFileSync(path('../preview.png'), PNG.sync.write(preview));

console.log(`Atlas: ${sprites.length} sprites, ${frames.length} frames, ${ATLAS_WIDTH}×${height}`);
