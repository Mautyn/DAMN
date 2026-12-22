import { Application } from 'pixi.js';
import { loadAtlas } from './atlas.js';
import { createCharacterSelect } from './characters.js';
import { connect } from './connection.js';
import { listenToMovement } from './keyboard.js';
import { createLogin, request } from './login.js';
import { listenToAim } from './mouse.js';
import { createStartScene } from './startScene.js';
import { createWorldScene } from './worldScene.js';

const status = document.querySelector<HTMLElement>('#status');
const menu = document.querySelector<HTMLElement>('#menu');
if (!status || !menu) throw new Error('Missing #status or #menu element');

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

  const characters = createCharacterSelect((character) => connection.join(character));
  const login = createLogin(() => connection.reconnect());
  const connection = connect({
    onState(state) {
      // Nothing in the world is ours any more, so start over at the login form.
      if (state.kind === 'loggedOut' && world.root.visible) return location.reload();
      // Deleted in another tab, so go back to the list.
      if (state.kind === 'noCharacter') return location.reload();
      start.setOnline(state.kind === 'online' || state.kind === 'loggedOut');
      login.toggle(state.kind === 'loggedOut');
      status.hidden = state.kind === 'loggedOut';
      const choosing = state.kind === 'online' && !world.root.visible;
      // The list is read again whenever the screen comes back, perhaps for another account.
      if (choosing && menu.hidden) characters.refresh();
      menu.hidden = !choosing;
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
      menu.hidden = true;
    },
  });
  // The server then closes the connection, which brings the login form back.
  menu.querySelector('#logout')?.addEventListener('click', () => void request('logout'));
} catch (error) {
  console.error(error);
  status.textContent = 'The game could not start. Check that your browser supports WebGL.';
}
