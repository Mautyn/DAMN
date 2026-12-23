import { Tile, type TileMap } from '@damn/shared';
import { Container, Sprite } from 'pixi.js';
import { createGlow, createNight, type Light } from './night.js';
import { TILE } from './tileLayer.js';

/** The town is home, so it is brighter than the night on the start page. */
const DARKNESS = 0.6;
/** Tiles of night drawn outside the map, more than half of a screen. */
const MARGIN = 24;

/** Coloured light over the darkness, from the palette. */
const GLOWS = {
  lamp: { colour: [208, 119, 43], max: 0.28, radius: 4, fade: 34 },
  fire: { colour: [184, 69, 46], max: 0.35, radius: 6, fade: 44 },
  magic: { colour: [91, 52, 121], max: 0.3, radius: 6, fade: 40 },
} as const;

/** In pixels, from the bottom middle of the object. The middle of a glow is `glowY`. */
interface TownLight extends Omit<Light, 'x'> {
  x?: number;
  glow?: keyof typeof GLOWS;
  glowY?: number;
}
const STALL: TownLight = { y: -14, radius: 22, fade: 40, glow: 'lamp' };
const LIGHTS: Partial<Record<Tile, TownLight>> = {
  [Tile.well]: { y: -14, radius: 40, fade: 110, glow: 'magic' },
  [Tile.vault]: { y: -4, radius: 24, fade: 70, glow: 'magic' },
  [Tile.lamp]: { y: -4, radius: 24, fade: 80, glow: 'lamp', glowY: -8 },
  [Tile.chest]: { y: -10, radius: 20, fade: 60 },
  [Tile.brazier]: { y: -14, radius: 34, fade: 90, glow: 'fire' },
  [Tile.goldHeap]: { y: -8, radius: 22, fade: 40 },
  // Its window.
  [Tile.cottage]: { x: 8, y: -4, radius: 12, fade: 60, glow: 'lamp' },
  [Tile.inn]: { y: -24, radius: 44, fade: 60, glow: 'lamp', glowY: -4 },
  // Its forge.
  [Tile.smithy]: { x: 22, y: -10, radius: 26, fade: 50, glow: 'fire' },
  [Tile.stallFood]: STALL,
  [Tile.stallMagic]: STALL,
  [Tile.stallCloth]: STALL,
  [Tile.stallFruit]: STALL,
};

/** The darkness of a whole map with its lights, drawn once. In the pixels of the map. */
export function createTownNight(map: TileMap) {
  const root = new Container();
  const lights: Light[] = [];
  const glows: Sprite[] = [];
  const textures = new Map(
    Object.entries(GLOWS).map(([name, { colour, max, radius, fade }]) => [
      name,
      createGlow(colour, max, radius, fade),
    ]),
  );
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      const light = LIGHTS[map.at(x, y)];
      if (!light) continue;
      const middle = (x + 0.5) * TILE + (light.x ?? 0);
      const bottom = (y + 1) * TILE;
      lights.push({ ...light, x: middle + MARGIN * TILE, y: bottom + light.y + MARGIN * TILE });
      if (!light.glow) continue;
      const glow = new Sprite(textures.get(light.glow));
      glow.position.set(
        Math.round(middle - glow.width / 2),
        Math.round(bottom + (light.glowY ?? light.y) - glow.height / 2),
      );
      glows.push(glow);
    }
  const size = (tiles: number) => (tiles + 2 * MARGIN) * TILE;
  const darkness = createNight(size(map.width), size(map.height), DARKNESS, lights);
  const night = new Sprite(darkness);
  night.position.set(-MARGIN * TILE);
  root.addChild(night, ...glows);

  return {
    root,
    destroy() {
      root.destroy({ children: true });
      for (const texture of [darkness, ...textures.values()]) texture.destroy(true);
    },
  };
}
