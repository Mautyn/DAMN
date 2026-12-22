import { Application } from 'pixi.js';
import { loadAtlas } from './atlas.js';
import { connect } from './connection.js';
import { listenToMovement } from './keyboard.js';
import { listenToAim } from './mouse.js';
import { createStartScene } from './startScene.js';
import { createWorldScene } from './worldScene.js';

const status = document.querySelector<HTMLElement>('#status');
const play = document.querySelector<HTMLButtonElement>('#play');
if (!status || !play) throw new Error('Missing #status or #play element');

try {
  const app = new Application();
  await app.init({ background: '#08070c', resizeTo: window, antialias: false, roundPixels: true });
  document.body.prepend(app.canvas);

  const atlas = await loadAtlas();
  const start = createStartScene(atlas);
  const world = createWorldScene(atlas);
  const direction = listenToMovement();
  const aim = listenToAim(app.canvas);
  app.stage.addChild(start.root, world.root);
  const resize = () => {
    start.resize(app.screen.width, app.screen.height);
    world.resize(app.screen.width, app.screen.height);
  };
  resize();
  app.renderer.on('resize', resize);
  app.ticker.add(({ lastTime }) => {
    if (start.root.visible) start.update(lastTime / 1000);
    world.update(lastTime / 1000, { direction: direction(), aim: aim() }, connection);
  });

  const connection = connect({
    onState(state) {
      start.setOnline(state.kind === 'online');
      play.hidden = state.kind !== 'online' || world.root.visible;
      status.textContent =
        state.kind === 'online'
          ? `Work in progress. Online: ${state.count}`
          : state.kind === 'outdated'
            ? 'A new version is available. Refresh the page.'
            : 'Connecting to the server…';
    },
    onWorld(message) {
      world.receive(message);
      start.root.visible = false;
      play.hidden = true;
    },
  });
  play.addEventListener('click', () => connection.join());
} catch (error) {
  console.error(error);
  status.textContent = 'The game could not start. Check that your browser supports WebGL.';
}
