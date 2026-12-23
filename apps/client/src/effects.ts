import { CLASS_ITEMS, WAVE, type ClassId, type EffectState, type Vector } from '@damn/shared';
import { Container, Sprite, Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { particlesOf } from './effectParticles.js';
import { TILE } from './tileLayer.js';

type Colour = readonly [number, number, number];

interface Area {
  /** Colours of the palette. */
  edge: Colour;
  /** Covers the ground, so it has to be as dark as the ground. */
  fill?: Colour;
  /** Seconds until it disappears. Without it the area stays as long as the effect. */
  seconds?: number;
}

/** Items whose reach matters to the player show it on the ground. */
const AREAS: Partial<Record<ClassId, Area>> = {
  welldigger: { edge: [0x9c, 0x6e, 0x44], seconds: 0.5 },
  archer: { edge: [0x77, 0x75, 0x8a] },
  mage: { edge: [0x88, 0x1f, 0x2a], fill: [0x42, 0x0f, 0x1a] },
  herbalist: { edge: [0x52, 0x6a, 0x3c] },
};
/** The explosion of the Tome: a ring that grows in a few steps. */
const BLAST = { edge: [0xb8, 0x45, 0x2e] as const, steps: 3, seconds: 0.2 };
/** The ring of a wave on the ground, which grows like a blast. */
const RING = { edge: [0x78, 0xb6, 0xba] as const, steps: 6, seconds: WAVE.seconds };
/** Areas are drawn in blocks of this many art pixels. */
const BLOCK = 4;
const FILL_ALPHA = 130;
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
  /** From tiles to pixels. */
  snap: (tiles: number) => number,
) {
  const shown = new Map<
    number,
    { state: EffectState; age: number; root: Container; area: Sprite | null; particles: Sprite[] }
  >();
  const areas = new Map<string, Texture>();
  const waves = new Set<{ at: Vector; age: number; sprite: Sprite }>();

  /** The picture of the reach of an item at this moment, or null when there is nothing to show. */
  function areaOf(classId: ClassId, age: number) {
    const area = AREAS[classId];
    if (!area || age >= (area.seconds ?? Infinity)) return null;
    const step =
      classId === 'mage' ? Math.floor((age / BLAST.seconds) * BLAST.steps) + 1 : Infinity;
    const isBlast = step <= BLAST.steps;
    const key = isBlast ? `${classId}-${step}` : classId;
    let texture = areas.get(key);
    if (!texture) {
      const { radius } = CLASS_ITEMS[classId];
      texture = isBlast
        ? createArea((radius * step) / BLAST.steps, BLAST.edge)
        : createArea(radius, area.edge, area.fill);
      areas.set(key, texture);
    }
    return texture;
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
      const key = `wave-${step}`;
      const texture = areas.get(key) ?? createArea((WAVE.radius * step) / RING.steps, RING.edge);
      areas.set(key, texture);
      sprite.texture = texture;
      sprite.position.set(snap(at.x), snap(at.y));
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
            area: AREAS[state.class] ? addArea(root) : null,
            particles: [],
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

    /** Removes everything at once. */
    clear() {
      for (const { root } of shown.values()) root.destroy({ children: true });
      shown.clear();
      for (const { sprite } of waves) sprite.destroy();
      waves.clear();
    },

    /** Whether this player is hidden from monsters. */
    isCloaked: (player: number) =>
      [...shown.values()].some(({ state }) => state.class === 'shade' && state.player === player),

    /** Advances by a frame. `positionOf` tells where a player is drawn, if anywhere. */
    update(seconds: number, positionOf: (player: number) => Vector | undefined) {
      drawWaves(seconds);
      for (const effect of shown.values()) {
        const { state, root, area, particles } = effect;
        effect.age += seconds;
        const middle = CLASS_ITEMS[state.class].range > 0 ? state : positionOf(state.player);
        if (area) {
          const texture = areaOf(state.class, effect.age);
          area.visible = !!middle && !!texture;
          if (texture) area.texture = texture;
          if (middle) area.position.set(snap(middle.x), snap(middle.y));
        }
        const wanted = middle ? particlesOf(state.class, effect.age, state.id) : [];
        while (particles.length < wanted.length) {
          const sprite = root.addChild(new Sprite());
          sprite.anchor.set(0.5, 1);
          particles.push(sprite);
        }
        particles.forEach((sprite, i) => {
          const particle = wanted[i];
          sprite.visible = !!particle;
          if (!particle || !middle) return;
          const list = frames(particle.name);
          sprite.texture = list[particle.frame % list.length] as Texture;
          sprite.position.set(
            snap(middle.x + particle.x),
            snap(middle.y + particle.y - particle.height),
          );
        });
      }
    },
  };
}
