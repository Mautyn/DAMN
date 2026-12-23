import { Tile, type TileMap, type Vector } from '@damn/shared';
import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { COLOUR, createGlow, createLight, type Light } from './night.js';
import { standOn } from './tileLayer.js';
import type { View } from './view.js';

/** The town is home, so it is brighter than the night on the start page. */
const DARKNESS = 0.6;

/** Night drawn outside the screen, in art pixels. More than half of the panel. */
const MARGIN = 96;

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
  // The lamps by its door.
  [Tile.mootHall]: { y: -18, radius: 30, fade: 70, glow: 'lamp', glowY: -10 },
  [Tile.doormat]: { y: -26, radius: 20, fade: 60, glow: 'lamp' },
  [Tile.reeve]: { y: -18, radius: 34, fade: 70, glow: 'lamp' },
  [Tile.hearth]: { y: -10, radius: 44, fade: 100, glow: 'fire' },
  [Tile.hallTable]: { y: -26, radius: 30, fade: 70, glow: 'lamp' },
  [Tile.goldHeap]: { y: -8, radius: 22, fade: 40 },
  [Tile.goldPile]: { y: -6, radius: 14, fade: 30 },
  [Tile.vaultHatch]: { y: -10, radius: 20, fade: 50, glow: 'lamp' },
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

/**
 * The darkness of a whole map with its lights. They are attached to upright pictures, so each light
 * is a sprite of its own that moves with its object when the camera turns.
 */
export function createTownNight(map: TileMap, view: View) {
  const root = new Container();
  const night = root.addChild(new Container());
  const darkness = night.addChild(new Sprite(Texture.WHITE));
  darkness.anchor.set(0.5);
  darkness.tint = `rgb(${COLOUR.join()})`;
  darkness.alpha = DARKNESS;
  // Drawn apart from the world, because the lights brighten only the darkness. One texture pixel per
  // art pixel, and drawn again only when the camera turns or leaves the area.
  const area = (night.boundsArea = new Rectangle());
  night.cacheAsTexture({ resolution: 1, antialias: false, scaleMode: 'nearest' });

  const textures = new Map<string, Texture>();
  const textureOf = (key: string, create: () => Texture) => {
    const texture = textures.get(key) ?? create();
    textures.set(key, texture);
    return texture;
  };
  const places: (() => void)[] = [];
  let lastVersion = NaN;

  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      const tile = map.at(x, y);
      const light = LIGHTS[tile];
      if (!light) continue;
      const { radius, fade } = light;
      const lit = textureOf(`${radius}-${fade}`, () => createLight(DARKNESS, radius, fade));
      const spot = night.addChild(new Sprite(lit));
      spot.anchor.set(0.5);
      spot.blendMode = 'min';
      let glow: Sprite | null = null;
      if (light.glow) {
        const { colour, max, ...size } = GLOWS[light.glow];
        const create = () => createGlow(colour, max, size.radius, size.fade);
        glow = root.addChild(new Sprite(textureOf(light.glow, create)));
        glow.anchor.set(0.5);
      }
      places.push(() => {
        const { feet } = standOn(view, tile, x, y);
        const middle = feet.x + (light.x ?? 0);
        spot.position.set(middle, feet.y + light.y);
        glow?.position.set(middle, feet.y + (light.glowY ?? light.y));
      });
    }

  return {
    root,
    /** The place of the middle of the screen and the size of the screen, in art pixels. */
    update(centre: Vector, width: number, height: number) {
      const isTurned = view.version() !== lastVersion;
      if (isTurned) {
        lastVersion = view.version();
        for (const place of places) place();
      }
      const isInside =
        Math.abs(centre.x - darkness.x) < MARGIN / 2 &&
        Math.abs(centre.y - darkness.y) < MARGIN / 2;
      if (!isTurned && isInside) return;
      darkness.position.set(Math.round(centre.x), Math.round(centre.y));
      // The middle of the screen is not where the player stands, because of the panel.
      area.width = 2 * (Math.ceil(width / 2) + MARGIN);
      area.height = 2 * (Math.ceil(height / 2) + MARGIN);
      area.x = darkness.x - area.width / 2;
      area.y = darkness.y - area.height / 2;
      darkness.setSize(area.width, area.height);
      night.updateCacheTexture();
    },
    destroy() {
      root.destroy({ children: true });
      for (const texture of textures.values()) texture.destroy(true);
    },
  };
}
