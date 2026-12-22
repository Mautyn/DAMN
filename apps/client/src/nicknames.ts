import { Container, Text } from 'pixi.js';
import type { WorldMessage } from './connection.js';

/** From the palette: the outline, light steel and gold. */
const COLOURS = { shadow: '#08070c', other: '#adaebb', party: '#e0ae3e' };
/** The font is on whole pixels only at this size. */
const FONT = { fontFamily: 'Well Damn', fontSize: 12 };
/** From the feet to the bottom of the text, in art pixels. */
const HEIGHT = 17;

/** A player as drawn, in art pixels. */
interface Drawn {
  id: number;
  x: number;
  y: number;
}

/** Nicknames above the heads of other players. Those of the party stand out. Their HP is secret. */
export function createNicknames(layer: Container) {
  let names = new Map<number, string>();
  let party = new Set<number>();
  const labels = new Map<number, { root: Container; text: Text }>();

  function createLabel(name: string) {
    const root = layer.addChild(new Container());
    const add = (fill: string, offset: number) => {
      const text = root.addChild(
        new Text({
          text: name,
          style: { ...FONT, fill },
          resolution: 1,
          textureStyle: { scaleMode: 'nearest' },
        }),
      );
      text.position.set(offset - Math.floor(text.width / 2), offset - HEIGHT - FONT.fontSize);
      return text;
    };
    add(COLOURS.shadow, 1);
    // White, because the tint can only darken it.
    return { root, text: add('#ffffff', 0) };
  }

  function clear() {
    for (const { root } of labels.values()) root.destroy({ children: true });
    labels.clear();
  }

  return {
    receive(message: WorldMessage) {
      if (message.t === 'party') party = new Set(message.members.map(({ id }) => id));
      if (message.t === 'players')
        names = new Map(message.players.map(({ id, name }) => [id, name]));
      if (message.t === 'entered') clear();
    },
    /** Shows a nickname above each of these players and no others. */
    draw(players: Drawn[]) {
      const visible = new Set(players.map(({ id }) => id));
      for (const [id, { root }] of labels) {
        if (visible.has(id)) continue;
        root.destroy({ children: true });
        labels.delete(id);
      }
      for (const { id, x, y } of players) {
        const name = names.get(id);
        if (!name) continue;
        let label = labels.get(id);
        if (!label) labels.set(id, (label = createLabel(name)));
        label.root.position.set(x, y);
        label.root.zIndex = party.has(id) ? 1 : 0;
        label.text.tint = party.has(id) ? COLOURS.party : COLOURS.other;
      }
    },
  };
}
