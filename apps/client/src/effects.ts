import {
  CLASS_ITEMS,
  specialOf,
  WAVE,
  type ClassId,
  type EffectState,
  type Feat,
  type SpecialId,
  type Vector,
} from '@damn/shared';
import { Container, Sprite, Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { lookOf, STRIKES, type Colour } from './effectLooks.js';
import { particlesOf } from './effectParticles.js';
import { createFeats } from './feats.js';
import type { Particles } from './particles.js';
import { TILE, type View } from './view.js';

/** The blast of the Tome: a ring that grows in a few steps. */
const BLAST = { steps: 3, seconds: 0.2 };
/** The ring that shows the reach of a special when it starts. */
const REACH = { steps: 5, seconds: 0.25 };
/** How long a strike is seen on a monster. */
const STRIKE_SECONDS = 0.35;
/** Strikes that stand on the ground. The others are at the height of the body, in tiles. */
const STANDING: readonly SpecialId[] = ['thunder', 'jaws'];
const BODY_HEIGHT = 0.2;
/** The ring of a wave on the ground, which grows like a blast. */
const RING = { edge: [0x78, 0xb6, 0xba] as const, steps: 6, seconds: WAVE.seconds };
/** Areas are drawn in blocks of this many art pixels. */
const BLOCK = 4;
const FILL_ALPHA = 130;
/** Whose item does what. */
const FEAT_CLASSES: Record<Feat, ClassId> = {
  leap: 'warrior',
  quake: 'welldigger',
  blink: 'shade',
  blast: 'mage',
  thorns: 'herbalist',
};
/** How visible the effects of others are, because many of them can overlap in a party. */
const OTHERS_ALPHA = 0.5;

/** A circle made of blocks. One texture pixel per block. */
export function createArea(radius: number, edge: Colour, fill?: Colour) {
  const size = 2 * Math.round((radius * TILE) / BLOCK);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is not available');
  const image = context.createImageData(size, size);
  const isInside = (x: number, y: number) =>
    Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) <= size / 2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      if (!isInside(x, y)) continue;
      const isEdge = ![-1, 1].every((n) => isInside(x + n, y) && isInside(x, y + n));
      const colour = isEdge ? edge : fill;
      if (colour) image.data.set([...colour, isEdge ? 255 : FILL_ALPHA], (y * size + x) * 4);
    }
  context.putImageData(image, 0, 0);
  const texture = Texture.from(canvas, true);
  texture.source.scaleMode = 'nearest';
  return texture;
}

/** Draws the class items at work around the player. */
export function createEffects(
  frames: (name: AnimationName) => Texture[],
  /** Below everything that stands or flies, so that no effect ever covers a threat. */
  marks: Container,
  /** Above the monsters and below all projectiles, for what is seen on a monster for a moment. */
  blows: Container,
  view: View,
  particles: Particles,
) {
  const shown = new Map<
    number,
    {
      state: EffectState;
      age: number;
      root: Container;
      area: Sprite;
      ring: Sprite;
      pictures: Sprite[];
    }
  >();
  const areas = new Map<string, Texture>();
  const waves = new Set<{ at: Vector; age: number; sprite: Sprite }>();
  const hits = new Set<{
    list: Texture[];
    age: number;
    sprite: Sprite;
    at: Vector;
    height: number;
  }>();

  /** The same circle is drawn only once. */
  function circle(radius: number, edge: Colour, fill?: Colour) {
    const key = [radius, edge, fill].join();
    let texture = areas.get(key);
    if (!texture) areas.set(key, (texture = createArea(radius, edge, fill)));
    return texture;
  }

  const feats = createFeats(frames, { marks, blows }, view, particles, circle, BLOCK);

  /** The picture of the reach of an item at this moment, or null when there is nothing to show. */
  function areaOf({ class: classId, special }: EffectState, age: number) {
    const { edge, fill, areaSeconds = Infinity, blast } = lookOf(classId, special);
    const { radius } = CLASS_ITEMS[classId];
    const step = Math.floor((age / BLAST.seconds) * BLAST.steps) + 1;
    if (blast && step <= BLAST.steps) return circle((radius * step) / BLAST.steps, blast);
    return edge && age < areaSeconds ? circle(radius, edge, fill) : null;
  }

  /** The ring around the user that shows how far the special reaches, while it grows. */
  function ringOf({ class: classId, special }: EffectState, age: number) {
    const { ring } = lookOf(classId, special);
    const step = Math.floor((age / REACH.seconds) * REACH.steps) + 1;
    if (!special || !ring || step > REACH.steps) return null;
    return circle((specialOf(special).radius * step) / REACH.steps, ring);
  }

  function addArea(parent: Container) {
    const area = parent.addChild(new Sprite());
    area.anchor.set(0.5);
    area.scale.set(BLOCK);
    return area;
  }

  function drawWaves(seconds: number) {
    for (const wave of waves) {
      const { at, sprite } = wave;
      const step = Math.floor((wave.age / RING.seconds) * RING.steps) + 1;
      wave.age += seconds;
      if (step > RING.steps) {
        sprite.destroy();
        waves.delete(wave);
        continue;
      }
      sprite.texture = circle((WAVE.radius * step) / RING.steps, RING.edge);
      sprite.position.copyFrom(view.place(at));
    }
  }

  function drawHits(seconds: number) {
    for (const hit of hits) {
      const { list, sprite, at, height } = hit;
      const frame = Math.floor((hit.age / STRIKE_SECONDS) * 3);
      hit.age += seconds;
      if (frame < 3) {
        sprite.texture = list[frame % list.length] as Texture;
        // The camera may turn meanwhile.
        sprite.position.copyFrom(view.place(at, { x: 0, y: -height }));
      } else {
        sprite.destroy();
        hits.delete(hit);
      }
    }
  }

  return {
    /** Takes over the list of all effects nearby. */
    receive(effects: EffectState[], self: number) {
      const gone = new Map(shown);
      for (const state of effects)
        if (!gone.delete(state.id)) {
          const root = marks.addChild(new Container());
          root.alpha = state.player === self ? 1 : OTHERS_ALPHA;
          shown.set(state.id, {
            state,
            age: 0,
            root,
            area: addArea(root),
            ring: addArea(root),
            pictures: [],
          });
        }
      for (const [id, { root }] of gone) {
        root.destroy({ children: true });
        shown.delete(id);
      }
    },

    /** A wave starts to spread from here. */
    wave({ x, y }: Vector) {
      waves.add({ at: { x, y }, age: 0, sprite: addArea(marks) });
    },

    /** A special does something to monsters at these spots. */
    strike(special: SpecialId, spots: readonly Vector[]) {
      const name = STRIKES[special];
      if (!name) return;
      const height = STANDING.includes(special) ? 0 : BODY_HEIGHT;
      for (const { x, y } of spots) {
        const sprite = blows.addChild(new Sprite());
        sprite.anchor.set(0.5, 1);
        sprite.position.copyFrom(view.place({ x, y }, { x: 0, y: -height }));
        hits.add({ list: frames(name), age: 0, sprite, at: { x, y }, height });
      }
    },

    /** Someone's item does something in this moment. */
    feat(
      message: Parameters<typeof feats.perform>[0],
      self: number,
      picture: Parameters<typeof feats.perform>[3],
    ) {
      const user = [...shown.values()].find(
        ({ state }) =>
          state.player === message.player && FEAT_CLASSES[message.feat] === state.class,
      );
      const item = user?.state ?? { class: FEAT_CLASSES[message.feat], special: null };
      feats.perform(message, item, message.player === self, picture);
    },
    /** How high above the ground a player is right now, in tiles. */
    heightOf: feats.heightOf,
    lunge: feats.lunge,

    /** Removes everything at once. */
    clear() {
      for (const { root } of shown.values()) root.destroy({ children: true });
      shown.clear();
      for (const { sprite } of waves) sprite.destroy();
      waves.clear();
      for (const { sprite } of hits) sprite.destroy();
      hits.clear();
      feats.clear();
    },

    /** Whether this player is hidden from monsters. */
    isCloaked: (player: number) =>
      [...shown.values()].some(({ state }) => state.class === 'shade' && state.player === player),

    /** Advances by a frame. `positionOf` tells where a player is drawn, if anywhere. */
    update(seconds: number, positionOf: (player: number) => Vector | undefined) {
      drawWaves(seconds);
      drawHits(seconds);
      feats.update(seconds);
      const glowing = [...shown.values()].flatMap(({ state, root }) => {
        const at = CLASS_ITEMS[state.class].range === 0 && positionOf(state.player);
        // Hiding would make no sense with sparks around.
        return at && state.class !== 'shade' ? [{ state, at, alpha: root.alpha }] : [];
      });
      feats.glow(glowing, seconds);
      for (const effect of shown.values()) {
        const { state, root, area, ring, pictures } = effect;
        const user = positionOf(state.player);
        const middle = CLASS_ITEMS[state.class].range > 0 ? state : user;
        const put = (sprite: Sprite, at: Vector | undefined, texture: Texture | null) => {
          sprite.visible = !!at && !!texture;
          if (texture) sprite.texture = texture;
          if (at) sprite.position.copyFrom(view.place(at));
        };
        put(area, middle, areaOf(state, effect.age));
        put(ring, user, ringOf(state, effect.age));
        if (effect.age === 0) feats.begin(state, user, root.alpha);
        effect.age += seconds;
        const wanted = middle ? particlesOf(state.class, state.special, effect.age, state.id) : [];
        while (pictures.length < wanted.length) {
          const sprite = root.addChild(new Sprite());
          sprite.anchor.set(0.5, 1);
          pictures.push(sprite);
        }
        pictures.forEach((sprite, i) => {
          const particle = wanted[i];
          sprite.visible = !!particle;
          if (!particle || !middle) return;
          const list = frames(particle.name);
          sprite.texture = list[particle.frame % list.length] as Texture;
          const { heading, height, below = 0 } = particle;
          sprite.scale.x = heading && view.toScreen(heading).x < 0 ? -1 : 1;
          const foot = { x: middle.x + particle.x, y: middle.y + particle.y };
          sprite.position.copyFrom(view.place(foot, { x: 0, y: below - height }));
        });
      }
    },
  };
}
