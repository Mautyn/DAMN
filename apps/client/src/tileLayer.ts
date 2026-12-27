import { sizeOf, Tile, type TileMap, type Vector } from '@damn/shared';
import { Sprite, type Container, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { hash } from './hash.js';
import { TILE, type View } from './view.js';

/** Tiles drawn past the edge of the screen, because the inn is more than 5 tiles high. */
const MARGIN = 6;

/** The bottom middle of the picture is the bottom middle of the tile. */
interface Standing {
  name: AnimationName;
  /** Without it the object does not move. */
  fps?: number;
  /** Whether the frames are not an animation, but pictures to pick from. */
  variants?: boolean;
}
/** What stands on a tile. */
const OBJECTS: Partial<Record<Tile, Standing>> = {
  [Tile.tree]: { name: 'objects/dead-tree/idle' },
  [Tile.well]: { name: 'objects/well/idle', fps: 5 },
  [Tile.overflowingWell]: { name: 'objects/overflowing-well/idle', fps: 8 },
  [Tile.cottage]: { name: 'objects/cottage/idle' },
  [Tile.ruin]: { name: 'objects/ruin/idle' },
  [Tile.vault]: { name: 'objects/vault/idle', fps: 5 },
  [Tile.rankingBoard]: { name: 'objects/ranking-board/idle' },
  [Tile.lamp]: { name: 'objects/lamp-post/idle', fps: 3 },
  [Tile.grave]: { name: 'objects/grave/idle' },
  [Tile.fence]: { name: 'objects/fence/idle' },
  [Tile.spruce]: { name: 'objects/spruce/idle' },
  [Tile.stump]: { name: 'objects/stump/idle' },
  [Tile.mushrooms]: { name: 'objects/mushrooms/idle' },
  [Tile.willow]: { name: 'objects/willow/idle' },
  [Tile.reeds]: { name: 'objects/reeds/idle' },
  [Tile.sunkenSkull]: { name: 'objects/sunken-skull/idle' },
  [Tile.burntTree]: { name: 'objects/burnt-tree/idle' },
  [Tile.chimney]: { name: 'objects/chimney/idle' },
  [Tile.cinders]: { name: 'objects/cinders/idle' },
  [Tile.obelisk]: { name: 'objects/obelisk/idle' },
  [Tile.ribs]: { name: 'objects/ribs/idle' },
  [Tile.thorns]: { name: 'objects/thorns/idle' },
  [Tile.chest]: { name: 'objects/chest/idle', fps: 3 },
  [Tile.pillar]: { name: 'objects/pillar/idle' },
  [Tile.tomb]: { name: 'objects/tomb/idle' },
  [Tile.nest]: { name: 'objects/nest/idle' },
  [Tile.barrel]: { name: 'objects/barrel/idle' },
  [Tile.anvil]: { name: 'objects/anvil/idle' },
  [Tile.lairChest]: { name: 'objects/lair-chest/closed' },
  [Tile.inn]: { name: 'objects/inn/idle' },
  [Tile.innSign]: { name: 'objects/inn-sign/idle' },
  [Tile.smithy]: { name: 'objects/smithy/idle', fps: 4 },
  [Tile.smithySign]: { name: 'objects/smithy-sign/idle' },
  [Tile.stallFood]: { name: 'objects/stall-food/idle', fps: 2 },
  [Tile.stallMagic]: { name: 'objects/stall-magic/idle', fps: 2 },
  [Tile.stallCloth]: { name: 'objects/stall-cloth/idle', fps: 2 },
  [Tile.stallFruit]: { name: 'objects/stall-fruit/idle', fps: 2 },
  [Tile.linden]: { name: 'objects/linden/idle' },
  [Tile.flowerbed]: { name: 'objects/flowerbed/idle' },
  [Tile.bench]: { name: 'objects/bench/idle' },
  [Tile.cart]: { name: 'objects/cart/idle' },
  [Tile.crate]: { name: 'objects/crate/idle' },
  [Tile.signpost]: { name: 'objects/signpost/idle' },
  [Tile.flowers]: { name: 'objects/flowers/idle', variants: true },
  [Tile.brazier]: { name: 'objects/brazier/idle', fps: 7 },
  [Tile.vaultShelf]: { name: 'objects/vault-shelf/idle' },
  [Tile.armourStand]: { name: 'objects/armour-stand/idle' },
  [Tile.goldHeap]: { name: 'objects/gold-heap/idle', fps: 2 },
  [Tile.hay]: { name: 'objects/hay/idle' },
  [Tile.giantMushroom]: { name: 'objects/giant-mushroom/idle' },
  [Tile.cobweb]: { name: 'objects/cobweb/idle' },
  [Tile.sheaf]: { name: 'objects/sheaf/idle' },
  [Tile.dragonGold]: { name: 'objects/dragon-gold/idle', fps: 3 },
  [Tile.candles]: { name: 'objects/candles/idle', fps: 3 },
  [Tile.bones]: { name: 'objects/bones/idle' },
  [Tile.roots]: { name: 'objects/roots/idle' },
  [Tile.bed]: { name: 'objects/bed/idle' },
  [Tile.goldenKnight]: { name: 'objects/golden-knight/idle' },
  [Tile.paintedEgg]: { name: 'objects/painted-egg/idle', fps: 2 },
  [Tile.hatchingEgg]: { name: 'objects/painted-egg/hatching', fps: 6 },
  [Tile.vaultHatch]: { name: 'objects/vault-hatch/idle', fps: 3 },
  [Tile.weaponRack]: { name: 'objects/weapon-rack/idle' },
  [Tile.sacks]: { name: 'objects/sacks/idle' },
  [Tile.goldPile]: { name: 'objects/gold-pile/idle', fps: 2 },
  [Tile.mootHall]: { name: 'objects/moot-hall/idle', fps: 3 },
  [Tile.reeve]: { name: 'objects/reeve/idle', fps: 2 },
  [Tile.hearth]: { name: 'objects/hearth/idle', fps: 7 },
  [Tile.hallTable]: { name: 'objects/hall-table/idle', fps: 3 },
  [Tile.stool]: { name: 'objects/stool/idle' },
};
const OPEN_CHEST: Standing = { name: 'objects/lair-chest/open', fps: 3 };
/** Low things that characters walk through, so they are drawn beneath whoever stands in them. */
const WALKED_THROUGH = new Set<Tile>([Tile.mushrooms, Tile.reeds, Tile.flowers]);
/** Trees wider than a tile. */
const TREES = new Set<Tile>([Tile.tree, Tile.spruce, Tile.willow, Tile.burntTree]);

interface Ground {
  base: AnimationName;
  /** Overlaps the neighbouring tiles of every ground further down in `GROUNDS`. */
  edge?: AnimationName;
  /** Whether the last variant of the base is a rare one, such as bones. */
  rare: boolean;
  /** What stands on it. */
  under: Tile[];
}
const COBBLE: Ground = { base: 'tiles/cobble/base', rare: false, under: [] };
const GROUNDS: Ground[] = [
  // First, so that the ground around them does not reach over their edges.
  { base: 'tiles/lane/base', rare: false, under: [Tile.lane] },
  { base: 'tiles/shaft/base', rare: false, under: [Tile.shaft] },
  { base: 'tiles/gate/bars', rare: false, under: [Tile.gate] },
  {
    base: 'tiles/grass/base',
    edge: 'tiles/grass-edge/edge',
    rare: true,
    under: [
      Tile.grass,
      Tile.grassFootprint,
      Tile.tree,
      Tile.cottage,
      Tile.ruin,
      Tile.grave,
      Tile.fence,
      Tile.inn,
      Tile.innSign,
      Tile.smithy,
      Tile.smithySign,
      Tile.linden,
      Tile.cart,
      Tile.signpost,
      Tile.flowers,
      Tile.mootHall,
    ],
  },
  {
    base: 'tiles/deepwood/base',
    edge: 'tiles/deepwood-edge/edge',
    rare: true,
    under: [Tile.deepwood, Tile.spruce, Tile.stump, Tile.mushrooms],
  },
  {
    base: 'tiles/mire/base',
    edge: 'tiles/mire-edge/edge',
    rare: true,
    under: [Tile.mire, Tile.willow, Tile.reeds, Tile.sunkenSkull],
  },
  {
    base: 'tiles/cinderlands/base',
    edge: 'tiles/cinderlands-edge/edge',
    rare: true,
    under: [Tile.cinderlands, Tile.burntTree, Tile.chimney, Tile.cinders, Tile.nest],
  },
  {
    base: 'tiles/blacklands/base',
    edge: 'tiles/blacklands-edge/edge',
    rare: true,
    under: [Tile.blacklands, Tile.obelisk, Tile.ribs, Tile.thorns],
  },
  {
    base: 'tiles/spill/base',
    rare: false,
    under: [Tile.spill, Tile.spillFootprint, Tile.overflowingWell],
  },
  { base: 'tiles/road/base', rare: false, under: [Tile.road] },
  { base: 'tiles/bog/base', rare: true, under: [Tile.bog] },
  { base: 'tiles/crypt/base', rare: false, under: [Tile.crypt, Tile.pillar, Tile.tomb] },
  { base: 'tiles/rising/base', rare: false, under: [Tile.rising] },
  { base: 'tiles/flood/base', rare: false, under: [Tile.flood] },
  { base: 'tiles/waking/base', rare: false, under: [Tile.waking] },
  { base: 'tiles/embers/base', rare: false, under: [Tile.embers] },
  { base: 'tiles/fire/base', rare: false, under: [Tile.fire] },
  { base: 'tiles/sprouts/base', rare: false, under: [Tile.sprouts] },
  { base: 'tiles/brambles/base', rare: false, under: [Tile.brambles] },
  { base: 'tiles/web/base', rare: false, under: [Tile.web] },
  { base: 'tiles/curse/base', rare: false, under: [Tile.curse] },
  { base: 'tiles/earth/base', rare: true, under: [Tile.earth] },
  { base: 'tiles/stubble/base', rare: true, under: [Tile.stubble] },
  { base: 'tiles/dream-boards/base', rare: false, under: [Tile.dreamBoards] },
  { base: 'tiles/palace-floor/base', rare: false, under: [Tile.palaceFloor] },
  {
    base: 'tiles/planks/base',
    rare: false,
    under: [
      Tile.planks,
      Tile.planksFootprint,
      Tile.barrel,
      Tile.doormat,
      Tile.reeve,
      Tile.hearth,
      Tile.hallTable,
      Tile.stool,
    ],
  },
  COBBLE,
];
const GROUND_OF = new Map(GROUNDS.flatMap((ground) => ground.under.map((tile) => [tile, ground])));
interface Wall {
  top: AnimationName;
  front?: AnimationName;
  /** The upper half of the front, if it is two tiles high. */
  upper?: AnimationName;
}
/** Each is drawn from above, with an upright front on every side that faces the player. */
const WALLS: Partial<Record<Tile, Wall>> = {
  // Its fronts are slanted, see `vaultDecorations.ts`.
  [Tile.vaultWall]: { top: 'tiles/vault-wall/top' },
  [Tile.hallWall]: {
    top: 'tiles/hall-wall/top',
    front: 'tiles/hall-wall/front',
    upper: 'tiles/hall-wall/upper',
  },
  [Tile.wall]: { top: 'tiles/wall/top', front: 'tiles/wall/front' },
  [Tile.crackedWall]: { top: 'tiles/cracked-wall/top', front: 'tiles/cracked-wall/front' },
  [Tile.logWall]: { top: 'tiles/log-wall/top', front: 'tiles/log-wall/front' },
  [Tile.brickWall]: { top: 'tiles/brick-wall/top', front: 'tiles/brick-wall/front' },
  [Tile.earthWall]: { top: 'tiles/earth-wall/top', front: 'tiles/earth-wall/front' },
  [Tile.rootWall]: { top: 'tiles/root-wall/top', front: 'tiles/root-wall/front' },
  [Tile.palaceWall]: { top: 'tiles/palace-wall/top', front: 'tiles/palace-wall/front' },
};
/** Everything not listed above stands on cobble. */
const groundOf = (tile: Tile) => GROUND_OF.get(tile) ?? COBBLE;
/** These stand on the same floor as whatever is in front of them. */
const ON_ANY_FLOOR = new Set<Tile>([
  Tile.pillar,
  Tile.lairChest,
  Tile.barrel,
  Tile.crate,
  Tile.grave,
  Tile.stump,
  Tile.brazier,
  Tile.hay,
  Tile.giantMushroom,
  Tile.cobweb,
  Tile.sheaf,
  Tile.dragonGold,
  Tile.candles,
  Tile.bones,
  Tile.roots,
  Tile.bed,
  Tile.goldenKnight,
  Tile.paintedEgg,
  Tile.hatchingEgg,
]);
/** In the order of the frames of an edge: north, east, south, west. */
const NEIGHBOURS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;
/** How bright a front is that is seen from the side, 0 to 1. */
const SIDE_LIGHT = 0.6;
/** Fronts narrower than this part of a tile are not drawn. */
const MIN_FRONT = 0.02;

/** Where the feet of an object are, by its bottom middle tile, and how near it is. */
export function standOn(view: View, tile: Tile, x: number, y: number) {
  const [width, depth] = sizeOf(tile);
  const centre = { x: x + 0.5, y: y + 1 - depth / 2 };
  const { feet, nearer } = view.standing(width, depth);
  return { feet: view.place(centre, { x: 0, y: feet }), depth: view.depth(centre) + nearer };
}

/**
 * Places a picture on the front of a wall that faces this side of the world. Its bottom lies along
 * the wall and its sides stay upright. `left` is the point on the ground below its left edge, and
 * its top is `height` art pixels above it.
 */
export function hangOnWall(view: View, sprite: Sprite, left: Vector, side: Vector, height: number) {
  const facing = view.toScreen(side);
  sprite.visible = facing.y > MIN_FRONT;
  if (!sprite.visible) return;
  const { x, y } = view.place(left);
  sprite.position.set(x, y - height);
  sprite.skew.y = Math.atan2(-facing.x, facing.y);
  // How near its middle is.
  const half = sprite.texture.width / TILE / 2;
  sprite.zIndex = view.depth({ x: left.x + side.y * half, y: left.y - side.x * half });
  const light = Math.round(255 * (SIDE_LIGHT + (1 - SIDE_LIGHT) * facing.y));
  sprite.tint = (light << 16) | (light << 8) | light;
}

/** Draws the part of the map that is on the screen, so that the size of the map does not matter. */
export function createTileLayer(
  frames: (name: AnimationName) => Texture[],
  map: TileMap,
  view: View,
  /** Cached as a texture, so that tiles have no gaps between them while it turns. */
  ground: Container,
  /** Sorted, for the fronts of walls. */
  walls: Container,
  standing: Container,
  /** Whether anybody has seen this tile. The others stay dark. */
  isKnown: (x: number, y: number) => boolean = () => true,
) {
  const drawn = new Map<string, Sprite[]>();
  const animated = new Map<Sprite, { name: AnimationName; fps: number }>();
  /** Places the things that do not lie on the ground. Called whenever the camera turns. */
  const placed = new Map<Sprite, () => void>();
  /** The objects that stand on tiles, without the walls. */
  const objects = new Set<Sprite>();
  let lastVersion = view.version();
  let lastArea = '';
  /** The keys of the tiles with an open chest. */
  let openChests = new Set<string>();

  const add = (parent: Container, name: AnimationName, variant = 0) => {
    const list = frames(name);
    return parent.addChild(new Sprite(list[variant % list.length]));
  };

  /** Deep in the forest only every fourth tree is drawn. All of them would be a tangle. */
  function isLeftOut(x: number, y: number) {
    const tile = map.at(x, y);
    if (!TREES.has(tile) || NEIGHBOURS.some(([dx, dy]) => map.at(x + dx, y + dy) !== tile))
      return false;
    // Every other row, shifted so that the trees do not stand in columns.
    return y % 2 !== 0 || (x + y / 2) % 2 !== 0;
  }

  const stand = (sprite: Sprite, place: () => void) => {
    placed.set(sprite, place);
    place();
    return sprite;
  };

  /** The fronts of a wall. Only those that face the player are visible. */
  function drawFronts(x: number, y: number, { front, upper }: Wall, noise: number) {
    if (!front) return [];
    const names = upper ? [front, upper] : [front];
    // Not between two walls, and not where it would give away that there is something behind.
    const isOpen = ([dx, dy]: readonly [number, number]) =>
      !WALLS[map.at(x + dx, y + dy)] && isKnown(x + dx, y + dy);
    return NEIGHBOURS.filter(isOpen).flatMap(([dx, dy]) => {
      // The end of this edge of the tile that is on the left when seen from outside.
      const left = { x: x + (1 + dx - dy) / 2, y: y + (1 + dy + dx) / 2 };
      return names.map((name, level) => {
        const sprite = add(walls, name, noise);
        return stand(sprite, () =>
          hangOnWall(view, sprite, left, { x: dx, y: dy }, (level + 1) * TILE),
        );
      });
    });
  }

  function drawTile(x: number, y: number): Sprite[] {
    if (!isKnown(x, y)) return [];
    const tile = map.at(x, y);
    const noise = hash(x, y);
    const own = groundOf(
      ON_ANY_FLOOR.has(tile) && !map.isSolid(x, y + 1) ? map.at(x, y + 1) : tile,
    );

    const wall = WALLS[tile];
    if (wall) {
      const top = add(ground, wall.top, noise);
      top.position.set(x * TILE, y * TILE);
      return [top, ...drawFronts(x, y, wall, noise)];
    }

    const sprites = [add(ground, own.base, own.rare ? (noise % 41 === 0 ? 3 : noise % 3) : noise)];
    NEIGHBOURS.forEach(([dx, dy], side) => {
      const other = groundOf(map.at(x + dx, y + dy));
      if (other.edge && GROUNDS.indexOf(other) < GROUNDS.indexOf(own))
        sprites.push(add(ground, other.edge, side));
    });
    for (const sprite of sprites) sprite.position.set(x * TILE, y * TILE);

    const standsHere = openChests.has(`${x},${y}`) ? OPEN_CHEST : OBJECTS[tile];
    if (standsHere && !isLeftOut(x, y)) {
      const { name, fps, variants } = standsHere;
      const object = add(standing, name, variants ? noise : 0);
      object.anchor.set(0.5, 1);
      stand(object, () => {
        const { feet, depth } = standOn(view, tile, x, y);
        object.position.copyFrom(feet);
        // Whoever walks through a low plant is drawn over it, wherever in the tile the feet are.
        object.zIndex = WALKED_THROUGH.has(tile) ? depth - 1 : depth;
      });
      objects.add(object);
      if (fps) animated.set(object, { name, fps });
      sprites.push(object);
    }
    return sprites;
  }

  function erase(key: string, sprites: Sprite[]) {
    for (const sprite of sprites) {
      animated.delete(sprite);
      objects.delete(sprite);
      placed.delete(sprite);
      sprite.destroy();
    }
    drawn.delete(key);
  }

  /** Draws those of these tiles again that are on the screen. */
  function redraw(tiles: Vector[]) {
    let changes = false;
    for (const { x, y } of tiles) {
      const key = `${x},${y}`;
      const sprites = drawn.get(key);
      if (!sprites) continue;
      erase(key, sprites);
      drawn.set(key, drawTile(x, y));
      changes = true;
    }
    if (changes) ground.updateCacheTexture();
  }

  return {
    /**
     * Shows tiles that have changed or that somebody has just seen, and those next to them, because
     * the fronts of walls and the edges of the ground depend on their neighbours.
     */
    redrawAround(tiles: Vector[]) {
      const around = tiles.flatMap(({ x, y }) => [
        { x, y },
        ...NEIGHBOURS.map(([dx, dy]) => ({ x: x + dx, y: y + dy })),
      ]);
      redraw([...new Map(around.map((tile) => [`${tile.x},${tile.y}`, tile])).values()]);
    },
    /** Shows these chests open and all the others closed. */
    openChests(tiles: Vector[]) {
      const before = openChests;
      openChests = new Set(tiles.map(({ x, y }) => `${x},${y}`));
      const changed = [...new Set([...before, ...openChests])].filter(
        (key) => before.has(key) !== openChests.has(key),
      );
      redraw(
        changed.map((key) => {
          const [x = 0, y = 0] = key.split(',').map(Number);
          return { x, y };
        }),
      );
    },
    /** The objects nearer than `depth` whose pictures reach into this rectangle, in art pixels. */
    covers(depth: number, left: number, top: number, right: number, bottom: number) {
      return [...objects].filter(({ zIndex, position: { x, y }, texture: { width, height } }) => {
        const isAcross = x - width / 2 < right && x + width / 2 > left;
        return zIndex > depth && isAcross && y - height < bottom && y > top;
      });
    },
    /** The centre and the size of the screen in tiles, time in seconds. */
    update(centre: Vector, screen: { width: number; height: number }, time: number) {
      if (view.version() !== lastVersion) {
        lastVersion = view.version();
        for (const place of placed.values()) place();
      }

      // As far as the corners of the screen, so that nothing has to be drawn while the camera turns.
      const reach = Math.ceil(Math.hypot(screen.width, screen.height) / 2) + MARGIN;
      const left = Math.floor(centre.x) - reach;
      const right = Math.floor(centre.x) + reach;
      const top = Math.floor(centre.y) - reach;
      const bottom = Math.floor(centre.y) + reach;

      const area = [left, right, top, bottom].join();
      if (area !== lastArea) {
        lastArea = area;
        const outside = new Map(drawn);
        for (let y = top; y <= bottom; y++)
          for (let x = left; x <= right; x++) {
            const key = `${x},${y}`;
            if (!outside.delete(key)) drawn.set(key, drawTile(x, y));
          }
        for (const [key, sprites] of outside) erase(key, sprites);
        ground.updateCacheTexture();
      }

      for (const [sprite, { name, fps }] of animated) {
        const list = frames(name);
        sprite.texture = list[Math.floor(time * fps) % list.length] as Texture;
      }
    },
    destroy() {
      for (const [key, sprites] of drawn) erase(key, sprites);
    },
  };
}
