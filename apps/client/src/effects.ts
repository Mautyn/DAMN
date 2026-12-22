import { CLASS_ITEMS, type ClassId, type EffectState, type Vector } from '@damn/shared';
import { Sprite, Texture, type Container } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import { particlesOf } from './effectParticles.js';
import { TILE } from './tileLayer.js';

/** Items whose reach matters to the player get a circle on the ground, in palette colours. */
const CIRCLES: Partial<Record<ClassId, [number, number, number]>> = {
  welldigger: [0xe0, 0xae, 0x3e],
  archer: [0xad, 0xae, 0xbb],
  mage: [0xb8, 0x45, 0x2e],
  herbalist: [0x8f, 0x9c, 0x4c],
};
const EDGE_ALPHA = 150;
const FILL_ALPHA = 70;

/** A circle with a few dots inside. One texture pixel per art pixel, so that it stays pixel art. */
function createCircle(radius: number, [r, g, b]: [number, number, number]) {
  const size = Math.round(2 * radius * TILE);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is not available');
  const image = context.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const inside = size / 2 - Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2);
      const isDot = x % 4 === 0 && y % 4 === (x % 8 === 0 ? 0 : 2);
      const alpha = inside < 0 ? 0 : inside < 1 ? EDGE_ALPHA : isDot ? FILL_ALPHA : 0;
      image.data.set([r, g, b, alpha], (y * size + x) * 4);
    }
  context.putImageData(image, 0, 0);
  const texture = Texture.from(canvas, true);
  texture.source.scaleMode = 'nearest';
  return texture;
}

/** Draws the class items at work around the player. */
export function createEffects(
  frames: (name: AnimationName) => Texture[],
  /** Below and among everything that stands on the ground. */
  { marks, standing }: { marks: Container; standing: Container },
  /** From tiles to pixels. */
  snap: (tiles: number) => number,
) {
  const shown = new Map<
    number,
    { state: EffectState; age: number; circle: Sprite | null; particles: Sprite[] }
  >();
  const circles = new Map<ClassId, Texture>();

  function circleOf(classId: ClassId) {
    const colour = CIRCLES[classId];
    if (!colour) return null;
    let texture = circles.get(classId);
    if (!texture)
      circles.set(classId, (texture = createCircle(CLASS_ITEMS[classId].radius, colour)));
    const circle = marks.addChild(new Sprite(texture));
    circle.anchor.set(0.5);
    return circle;
  }

  return {
    /** Takes over the list of all effects nearby. */
    receive(effects: EffectState[]) {
      const gone = new Map(shown);
      for (const state of effects)
        if (!gone.delete(state.id))
          shown.set(state.id, { state, age: 0, circle: circleOf(state.class), particles: [] });
      for (const [id, { circle, particles }] of gone) {
        circle?.destroy();
        for (const sprite of particles) sprite.destroy();
        shown.delete(id);
      }
    },

    /** Whether this player is hidden from monsters. */
    isCloaked: (player: number) =>
      [...shown.values()].some(({ state }) => state.class === 'shade' && state.player === player),

    /** Advances by a frame. `positionOf` tells where a player is drawn, if anywhere. */
    update(seconds: number, positionOf: (player: number) => Vector | undefined) {
      for (const effect of shown.values()) {
        const { state, circle, particles } = effect;
        effect.age += seconds;
        const middle = CLASS_ITEMS[state.class].range > 0 ? state : positionOf(state.player);
        if (circle) {
          circle.visible = !!middle;
          if (middle) circle.position.set(snap(middle.x), snap(middle.y));
        }
        const wanted = middle ? particlesOf(state.class, effect.age, state.id) : [];
        while (particles.length < wanted.length) {
          const sprite = standing.addChild(new Sprite());
          sprite.anchor.set(0.5, 1);
          particles.push(sprite);
        }
        particles.forEach((sprite, i) => {
          const particle = wanted[i];
          sprite.visible = !!particle;
          if (!particle || !middle) return;
          const list = frames(particle.name);
          sprite.texture = list[particle.frame % list.length] as Texture;
          const y = middle.y + particle.y;
          sprite.position.set(snap(middle.x + particle.x), snap(y - particle.height));
          sprite.zIndex = y;
        });
      }
    },
  };
}
