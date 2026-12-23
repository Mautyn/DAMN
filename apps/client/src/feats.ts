import {
  CLASS_ITEMS,
  type ClassId,
  type EffectState,
  type ServerMessage,
  type Vector,
} from '@damn/shared';
import { Sprite, type Container, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import type { Burst } from './burst.js';
import { lookOf, type Colour } from './effectLooks.js';
import type { Particles } from './particles.js';
import { TILE, type View } from './view.js';

/** What class items do in one moment: the leap, the quake, the blink, the blasts and the thorns. */

type FeatMessage = Extract<ServerMessage, { t: 'feat' }>;

/** How visible the feats of others are, like their effects. */
const OTHERS_ALPHA = 0.5;
/** How long the Warrior is in the air, and how high, in tiles. */
const HOP = { seconds: 0.24, height: 0.9 };
/** Copies of the Shade on the way that it blinked. */
const SHADOWS = { count: 5, seconds: 0.3, tint: '#4b4859' };
/** Rings on the ground grow in steps, like everything made of blocks. */
const RING_STEPS = 6;
/** Rocks stand at these parts of the radius of a quake, so many on each circle. */
const ROCKS = [
  { away: 0.32, count: 5 },
  { away: 0.68, count: 9 },
];
/** Seconds between two sparks around someone whose item works. */
const AURA_SECONDS = 0.09;

/** Two shades for the pieces of a feat, the darker one for its rings. */
interface Shades {
  dark: string;
  light: string;
}
const CLASS_SHADES: Record<ClassId, Shades> = {
  warrior: { dark: '#b8452e', light: '#e0ae3e' },
  welldigger: { dark: '#9c6e44', light: '#e0ae3e' },
  archer: { dark: '#77758a', light: '#adaebb' },
  shade: { dark: '#4b4859', light: '#77758a' },
  mage: { dark: '#b8452e', light: '#e0ae3e' },
  herbalist: { dark: '#526a3c', light: '#8f9c4c' },
};
const toHex = (colour: Colour) =>
  `#${colour.map((part) => part.toString(16).padStart(2, '0')).join('')}`;
const fromHex = (hex: string): Colour => {
  const at = (i: number) => parseInt(hex.slice(i, i + 2), 16);
  return [at(1), at(3), at(5)];
};

/** The colours of the feats of an item. A special brings its own. */
export function shadesOf({ class: classId, special }: Pick<EffectState, 'class' | 'special'>) {
  const { dark, light } = CLASS_SHADES[classId];
  if (!special) return { dark, light };
  const { ring, blast, edge } = lookOf(classId, special);
  const own = blast ?? ring ?? edge;
  return own ? { dark: toHex(own), light } : { dark, light };
}

const BURSTS = {
  /** Dust all around, from landing or from the quake. */
  dust: {
    colours: ['#9c6e44', '#714a34', '#4b4859'],
    count: 22,
    size: 4,
    seconds: [0.3, 0.55],
    reach: [0.8, 2],
    jump: [0.2, 0.7],
    radius: 0.4,
    ring: true,
    layer: 'ground',
  },
  /** Where someone jumps off, away from where it goes. */
  takeOff: {
    colours: ['#9c6e44', '#714a34'],
    count: 8,
    size: 3,
    seconds: [0.2, 0.4],
    reach: [0.4, 1.1],
    jump: [0.1, 0.4],
    spread: 1.6,
    layer: 'ground',
  },
  /** Stones thrown up high. */
  stones: {
    colours: ['#77758a', '#4b4859', '#9c6e44'],
    count: 20,
    size: 3,
    seconds: [0.4, 0.7],
    reach: [0.3, 1.2],
    jump: [0.8, 1.6],
    radius: 3,
    layer: 'ground',
  },
  /** Everything is dragged to the middle. */
  drag: {
    colours: ['#9c6e44', '#a27050'],
    count: 30,
    size: 3,
    seconds: [0.3, 0.45],
    reach: [-4, -2.5],
    radius: 4.5,
    ring: true,
    layer: 'ground',
  },
  /** Smoke where the Shade was and where it is. */
  smoke: {
    colours: ['#4b4859', '#2f2b3a', '#77758a'],
    fade: '#2f2b3a',
    count: 14,
    size: 4,
    seconds: [0.3, 0.6],
    reach: [0.4, 1.1],
    rise: [0.2, 0.8],
    height: 0.2,
    radius: 0.2,
    layer: 'ground',
  },
  /** The first attack from hiding cuts the air in front of the Shade. */
  lunge: {
    colours: ['#78b6ba', '#adaebb', '#40748c'],
    count: 26,
    size: 3,
    seconds: [0.18, 0.32],
    reach: [1.2, 4.2],
    spread: 1,
    height: 0.5,
    rise: [0, 0],
    layer: 'air',
  },
  /** Embers of an explosion. */
  embers: {
    colours: ['#e0ae3e', '#d0772b', '#b8452e'],
    fade: '#420f1a',
    count: 16,
    size: 3,
    seconds: [0.3, 0.6],
    reach: [0.8, 2],
    jump: [0.4, 1.1],
    height: 0.3,
    layer: 'ground',
  },
  /** Leaves that carry health from a monster to the Herbalist. */
  life: {
    colours: ['#8f9c4c', '#526a3c'],
    count: 4,
    size: 3,
    seconds: [0.4, 0.6],
    reach: [0.3, 0.8],
    height: 0.4,
    jump: [0.2, 0.6],
    layer: 'ground',
  },
  /** Arrows shot into the sky, before they rain. */
  salvo: {
    colours: ['#adaebb', '#cfa071', '#77758a'],
    count: 12,
    size: 2,
    seconds: [0.2, 0.35],
    reach: [0.1, 0.5],
    rise: [2, 3.5],
    height: 0.6,
    layer: 'ground',
  },
  /** What the arrows break off where they hit, all over the area. */
  hail: {
    colours: ['#adaebb', '#77758a', '#9c6e44'],
    count: 18,
    size: 3,
    seconds: [0.2, 0.45],
    reach: [0.1, 0.6],
    jump: [0.3, 0.8],
    radius: CLASS_ITEMS.archer.radius * 0.9,
    layer: 'ground',
  },
  /** One spark that rises next to someone, over and over. */
  aura: {
    colours: ['#e0ae3e'],
    count: 1,
    size: 2,
    seconds: [0.4, 0.7],
    reach: [0, 0.2],
    rise: [0.6, 1.2],
    radius: 0.5,
    layer: 'ground',
  },
} as const satisfies Record<string, Burst>;

/** What a feat is made of, besides blocks. Everything starts after `delay` seconds. */
type Piece = { at: Vector; seconds: number; delay?: number } & (
  | {
      /** Plays its frames once, or this many times. */
      kind: 'picture';
      name: AnimationName;
      turns?: number;
      /** Above monsters, only for what is seen for a moment. */
      above?: boolean;
      /** In tiles. */
      height?: number;
    }
  /** A ring on the ground that grows up to this many tiles. */
  | { kind: 'ring'; radius: number; colour: string }
);

const between = (a: Vector, b: Vector, part: number): Vector => ({
  x: a.x + (b.x - a.x) * part,
  y: a.y + (b.y - a.y) * part,
});

/** The pieces of a feat. */
export function piecesOf({ feat, x, y, spots }: FeatMessage, { dark, light }: Shades): Piece[] {
  const at = { x, y };
  switch (feat) {
    case 'leap': {
      const { radius } = CLASS_ITEMS.warrior.impact;
      // It lands when the hop ends.
      const delay = HOP.seconds * 0.8;
      const [, ...stunned] = spots;
      return [
        ...stunned.map((spot): Piece => ({
          kind: 'picture',
          name: 'effects/stun/spin',
          at: spot,
          above: true,
          height: 1,
          seconds: CLASS_ITEMS.warrior.impact.stun,
          turns: 2,
          delay,
        })),
        { kind: 'picture', name: 'effects/crack/open', at, seconds: 0.9, delay },
        { kind: 'ring', at, radius, colour: light, seconds: 0.22, delay },
        { kind: 'ring', at, radius: radius * 1.2, colour: dark, seconds: 0.3, delay: delay + 0.08 },
      ];
    }
    case 'quake': {
      const { radius } = CLASS_ITEMS.welldigger.quake;
      const rocks = ROCKS.flatMap(({ away, count }) =>
        Array.from({ length: count }, (_, i): Piece => {
          const angle = ((i + away) / count) * 2 * Math.PI;
          return {
            kind: 'picture',
            name: 'effects/rock/rise',
            at: {
              x: x + Math.cos(angle) * away * radius,
              y: y + Math.sin(angle) * away * radius,
            },
            seconds: 0.4,
            // From the middle outwards, together with the rings.
            delay: away * 0.3,
          };
        }),
      );
      return [
        { kind: 'picture', name: 'effects/crack/open', at, seconds: 1.1 },
        // Not the light shade: rings this big would outshine the projectiles of monsters.
        ...[dark, '#714a34', '#714a34'].map((colour, i): Piece => ({
          kind: 'ring',
          at,
          radius: radius * (1 - i * 0.12),
          colour,
          seconds: 0.35,
          delay: i * 0.1,
        })),
        ...rocks,
      ];
    }
    case 'blink':
      return [
        { kind: 'ring', at, radius: 1.1, colour: light, seconds: 0.2 },
        ...(spots[0]
          ? [{ kind: 'ring', at: spots[0], radius: 0.8, colour: dark, seconds: 0.25 } as const]
          : []),
      ];
    case 'blast': {
      const { radius } = CLASS_ITEMS.mage.chain;
      return [
        {
          kind: 'picture',
          name: 'effects/blast/burst',
          at,
          height: -0.4,
          above: true,
          seconds: 0.3,
        },
        // Only one, because many explode at once.
        { kind: 'ring', at, radius, colour: dark, seconds: 0.2 },
      ];
    }
    case 'thorns':
      return [
        {
          kind: 'ring',
          at,
          radius: CLASS_ITEMS.herbalist.thorns.radius,
          colour: dark,
          seconds: 0.3,
        },
        ...spots.map((spot): Piece => ({
          kind: 'picture',
          name: 'effects/thorn/grow',
          at: spot,
          above: true,
          seconds: 0.45,
        })),
      ];
  }
}

/** How high above the ground someone is this many seconds after a leap began, in tiles. */
export const hopHeight = (age: number) => {
  const part = age / HOP.seconds;
  return part >= 0 && part < 1 ? 4 * HOP.height * part * (1 - part) : 0;
};

/** Draws the feats of everyone nearby. */
export function createFeats(
  frames: (name: AnimationName) => Texture[],
  layers: { marks: Container; blows: Container },
  view: View,
  particles: Particles,
  circle: (radius: number, edge: Colour) => Texture,
  /** Screen pixels of one pixel of a circle. */
  blockSize: number,
) {
  const shown = new Set<{ piece: Piece; age: number; sprite: Sprite }>();
  /** Bursts that wait for their moment. */
  const waiting = new Set<{ seconds: number; run: () => void }>();
  const hops = new Map<number, number>();
  const shadows = new Set<{ at: Vector; age: number; sprite: Sprite; alpha: number }>();
  let sinceAura = 0;

  function add(piece: Piece, alpha: number) {
    const isAbove = piece.kind === 'picture' && piece.above;
    const sprite = (isAbove ? layers.blows : layers.marks).addChild(new Sprite());
    // What lies on the ground has its middle there, and what stands has its feet.
    const isFlat = piece.kind === 'ring' || piece.name === 'effects/crack/open';
    sprite.anchor.set(0.5, isFlat ? 0.5 : 1);
    if (piece.kind === 'ring') sprite.scale.set(blockSize);
    sprite.alpha = alpha;
    sprite.visible = false;
    shown.add({ piece, age: -(piece.delay ?? 0), sprite });
  }

  const after = (seconds: number, run: () => void) => waiting.add({ seconds, run });

  function throwBlocks({ feat, x, y, spots }: FeatMessage, { dark, light }: Shades, alpha: number) {
    const at = { x, y };
    const [from] = spots;
    switch (feat) {
      case 'leap': {
        if (from) {
          const heading = Math.atan2(from.y - y, from.x - x);
          particles.burst(from, BURSTS.takeOff, { heading, alpha });
        }
        return after(HOP.seconds * 0.8, () => particles.burst(at, BURSTS.dust, { alpha }));
      }
      case 'quake':
        particles.burst(at, BURSTS.stones, { alpha });
        return particles.burst(at, BURSTS.dust, { alpha, scale: 1.6 });
      case 'blink':
        particles.burst(at, BURSTS.smoke, { alpha });
        if (from) particles.burst(from, BURSTS.smoke, { alpha });
        return;
      case 'blast':
        return particles.burst(at, BURSTS.embers, { alpha, colours: [dark, light] });
      case 'thorns':
        for (const spot of spots)
          particles.burst(spot, BURSTS.life, { alpha, colours: [dark, light], target: () => at });
    }
  }

  return {
    /** Someone does this right now. `picture` is what that player looks like. */
    perform(
      message: FeatMessage,
      item: Pick<EffectState, 'class' | 'special'>,
      isOwn: boolean,
      picture: { texture: Texture; mirrored: boolean } | null,
    ) {
      const alpha = isOwn ? 1 : OTHERS_ALPHA;
      const shades = shadesOf(item);
      for (const piece of piecesOf(message, shades)) add(piece, alpha);
      throwBlocks(message, shades, alpha);
      const { feat, player, spots } = message;
      if (feat === 'leap') hops.set(player, 0);
      const [from] = spots;
      if (feat !== 'blink' || !from || !picture) return;
      for (let i = 0; i < SHADOWS.count; i++) {
        const sprite = layers.marks.addChild(new Sprite(picture.texture));
        sprite.anchor.set(0.5, 1);
        sprite.tint = SHADOWS.tint;
        sprite.scale.x = picture.mirrored ? -1 : 1;
        const part = i / SHADOWS.count;
        // Those nearer to the end are fresher.
        shadows.add({
          at: between(from, message, part),
          age: -part * SHADOWS.seconds * 0.5,
          sprite,
          alpha,
        });
      }
    },

    /** The player attacks from hiding, in this direction in the world. */
    lunge(at: Vector, heading: number) {
      particles.burst(at, BURSTS.lunge, { heading });
    },

    /** An item starts to work here, aimed at a spot or around its user. */
    begin(state: EffectState, user: Vector | undefined, alpha: number) {
      const { class: classId } = state;
      const { dark, light } = shadesOf(state);
      if (classId === 'welldigger') particles.burst(user ?? state, BURSTS.drag, { alpha });
      if (classId === 'archer') {
        if (user) particles.burst(user, BURSTS.salvo, { alpha });
        const colours = state.special ? [dark, light] : BURSTS.hail.colours;
        // Together with the hits, which come twice per second.
        for (let at = 0.25; at < CLASS_ITEMS.archer.duration; at += 0.5)
          after(at, () => particles.burst(state, BURSTS.hail, { alpha, colours }));
      }
      if (classId === 'mage') {
        const colours = [dark, light];
        particles.burst(state, BURSTS.embers, { alpha, colours, scale: 1.5 });
        if (state.special) return;
        const at = { x: state.x, y: state.y };
        const name = 'effects/blast/burst';
        add({ kind: 'picture', name, at, height: -0.4, above: true, seconds: 0.3 }, alpha);
      }
    },

    /** Sparks around everyone whose item works, one at a time. */
    glow(users: readonly { state: EffectState; at: Vector; alpha: number }[], seconds: number) {
      sinceAura += seconds;
      if (sinceAura < AURA_SECONDS) return;
      sinceAura = 0;
      for (const { state, at, alpha } of users) {
        const { dark, light } = shadesOf(state);
        particles.burst(at, BURSTS.aura, { alpha, colours: [dark, light] });
      }
    },

    /** How high above the ground a player is right now, in tiles. */
    heightOf: (player: number) => hopHeight(hops.get(player) ?? Infinity),

    clear() {
      for (const { sprite } of [...shown, ...shadows]) sprite.destroy();
      shown.clear();
      shadows.clear();
      waiting.clear();
      hops.clear();
    },

    update(seconds: number) {
      for (const [player, age] of hops)
        if (age >= HOP.seconds) hops.delete(player);
        else hops.set(player, age + seconds);
      for (const event of waiting) {
        event.seconds -= seconds;
        if (event.seconds > 0) continue;
        waiting.delete(event);
        event.run();
      }
      for (const shadow of shadows) {
        const { at, sprite, alpha } = shadow;
        shadow.age += seconds;
        const left = 1 - Math.max(0, shadow.age) / SHADOWS.seconds;
        if (left <= 0) {
          sprite.destroy();
          shadows.delete(shadow);
          continue;
        }
        // Fades in steps, like everything else.
        sprite.alpha = (alpha * 0.7 * Math.ceil(left * 4)) / 4;
        sprite.position.copyFrom(view.place(at));
      }
      for (const one of shown) {
        const { piece, sprite } = one;
        one.age += seconds;
        const part = one.age / piece.seconds;
        if (part >= 1) {
          sprite.destroy();
          shown.delete(one);
          continue;
        }
        sprite.visible = part >= 0;
        if (part < 0) continue;
        if (piece.kind === 'ring') {
          const step = Math.floor(part * RING_STEPS) + 1;
          sprite.texture = circle((piece.radius * step) / RING_STEPS, fromHex(piece.colour));
        } else {
          const list = frames(piece.name);
          sprite.texture = list[
            Math.floor(part * (piece.turns ?? 1) * list.length) % list.length
          ] as Texture;
        }
        const height = piece.kind === 'picture' ? (piece.height ?? 0) : 0;
        sprite.position.copyFrom(view.place(piece.at, { x: 0, y: -height }));
      }
    },
  };
}

/** From tiles to art pixels, for whoever is in the air. */
export const toPixels = (height: number) => Math.round(height * TILE);
