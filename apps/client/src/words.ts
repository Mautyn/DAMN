import { Container, Text } from 'pixi.js';

/** From the palette. */
const SHADOW = '#08070c';

/** Words in the world with a shadow, in the middle of the container and below its top. */
export function createWords(words: string, colour: string) {
  const root = new Container();
  for (const [fill, offset] of [
    [SHADOW, 1],
    [colour, 0],
  ] as const) {
    const text = root.addChild(
      new Text({
        text: words,
        // The font is on whole pixels only at this size.
        style: { fontFamily: 'Well Damn', fontSize: 12, fill },
        resolution: 1,
        textureStyle: { scaleMode: 'nearest' },
      }),
    );
    text.position.set(offset - Math.floor(text.width / 2), offset);
  }
  return root;
}
