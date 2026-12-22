import { Tile, type TileMap } from '@damn/shared';
import { Sprite } from 'pixi.js';
import { createNight, type Light } from './night.js';
import { TILE } from './tileLayer.js';

/** The town is home, so it is brighter than the night on the start page. */
const DARKNESS = 0.6;
/** Tiles of night drawn outside the map, more than half of a screen. */
const MARGIN = 24;
/** Pixels, from the bottom middle of the object. */
const LIGHTS: Partial<Record<Tile, Omit<Light, 'x'> & { x?: number }>> = {
  [Tile.well]: { y: -14, radius: 40, fade: 110 },
  [Tile.vault]: { y: -4, radius: 24, fade: 70 },
  [Tile.lamp]: { y: -4, radius: 24, fade: 80 },
  [Tile.chest]: { y: -10, radius: 20, fade: 60 },
  // Its window.
  [Tile.cottage]: { x: 8, y: -4, radius: 12, fade: 60 },
};

/** The darkness of a whole map, drawn once. Its position is in the pixels of the map. */
export function createTownNight(map: TileMap) {
  const lights: Light[] = [];
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      const light = LIGHTS[map.at(x, y)];
      if (!light) continue;
      lights.push({
        ...light,
        x: (x + MARGIN + 0.5) * TILE + (light.x ?? 0),
        y: (y + MARGIN + 1) * TILE + light.y,
      });
    }
  const size = (tiles: number) => (tiles + 2 * MARGIN) * TILE;
  const night = new Sprite(createNight(size(map.width), size(map.height), DARKNESS, lights));
  night.position.set(-MARGIN * TILE);
  return night;
}
