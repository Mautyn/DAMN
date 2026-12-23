import type { CrownedState, Vector } from '@damn/shared';
import { Container, Sprite, type Texture } from 'pixi.js';
import type { AnimationName } from './atlas.js';
import type { WorldMessage } from './connection.js';
import { createWords } from './words.js';

/** From the palette: gold and light steel. */
const COLOURS = { own: '#e0ae3e', other: '#adaebb' };
/** Between the picture of the monster and the crown, in art pixels. The health bar fits there. */
const GAP = 4;
const FONT_HEIGHT = 12;

/** A monster as drawn: its feet and the height of its picture, in art pixels. */
interface Drawn extends Vector {
  id: number;
  height: number;
}

/** A crown and a name above every nemesis. The player's own stands out. */
export function createCrowns(frames: (name: AnimationName) => Texture[], layer: Container) {
  let crowned = new Map<number, CrownedState>();
  const shown = new Map<number, Container>();

  function create({ name, isOwn }: CrownedState) {
    const root = layer.addChild(new Container());
    const [texture] = frames('effects/crown/gold');
    const crown = root.addChild(new Sprite(texture));
    crown.anchor.set(0.5, 1);
    const words = root.addChild(createWords(name, isOwn ? COLOURS.own : COLOURS.other));
    words.position.y = -crown.height - FONT_HEIGHT - 1;
    return root;
  }

  function remove(id: number) {
    shown.get(id)?.destroy({ children: true });
    shown.delete(id);
  }

  return {
    receive(message: WorldMessage) {
      if (message.t !== 'nemesis') return;
      crowned = new Map(message.near.map((state) => [state.id, state]));
      for (const id of shown.keys()) if (!crowned.has(id)) remove(id);
    },
    /** Shows them above those of these monsters that have one. */
    draw(monsters: Drawn[]) {
      const visible = new Map(monsters.map((monster) => [monster.id, monster]));
      for (const id of shown.keys()) if (!visible.has(id)) remove(id);
      for (const [id, state] of crowned) {
        const monster = visible.get(id);
        if (!monster) continue;
        let root = shown.get(id);
        if (!root) shown.set(id, (root = create(state)));
        root.position.set(monster.x, monster.y - monster.height - GAP);
      }
    },
  };
}
