import { Application } from 'pixi.js';
import { loadAtlas } from './atlas.js';
import { createCharacterSelect } from './characters.js';
import { createAudio } from './audio/audio.js';
import { createWorldSounds } from './audio/worldSounds.js';
import { connect } from './connection.js';
import { createInventory } from './inventory.js';
import { listenToMovement } from './keyboard.js';
import { createLogin, request } from './login.js';
import { listenToAim } from './mouse.js';
import { createSettings } from './settings.js';
import { createSettingsWindow, nameOf } from './settingsWindow.js';
import { createStartScene } from './startScene.js';
import { el } from './ui/components.js';
import { createVitals } from './vitals.js';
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
  const settings = createSettings(() => localStorage);
  const world = createWorldScene(atlas, () => settings.get().shake);
  const audio = createAudio();
  audio.setMusic('town');
  const sounds = createWorldSounds(audio);
  const vitals = createVitals();
  const inventory = createInventory({
    move: (from, to) => connection.moveItem(from, to),
    drop: (position) => connection.dropItem(position),
  });
  // Only what exists so far. The full HUD fills the rest.
  const panel = el('aside', 'side-panel', vitals.root, inventory.root);
  const prompt = el('p', 'prompt');
  panel.hidden = prompt.hidden = true;
  document.body.append(panel, inventory.description, prompt);
  /** Says what the key for interacting would do now. */
  const showPrompt = () => {
    const drop = world.reachableDrop();
    const key = nameOf(settings.get().keys.interact);
    const text = drop
      ? inventory.isFull()
        ? 'Your backpack is full'
        : `${key}  ${drop.item.name}`
      : '';
    if (prompt.textContent !== text) prompt.textContent = text;
    prompt.hidden = !text;
  };
  window.addEventListener('keydown', ({ code, repeat }) => {
    if (repeat || settingsWindow.isOpen() || code !== settings.get().keys.interact) return;
    const drop = world.reachableDrop();
    if (drop && !inventory.isFull()) inventory.request(() => connection.pickUp(drop.id));
  });
  const direction = listenToMovement(() => settings.get().keys);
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
    const input = settingsWindow.isOpen()
      ? { direction: { x: 0, y: 0 }, aim: { ...aim(), held: false } }
      : { direction: direction(), aim: aim() };
    world.update(lastTime / 1000, input, actions);
    showPrompt();
  });

  const settingsWindow = createSettingsWindow(settings, () => audio.play('loot'));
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
            : state.kind === 'replaced'
              ? 'You are playing in another window. Refresh the page to play here.'
              : state.kind === 'connecting' && state.restarting
                ? 'The server is restarting. You will be back in a moment.'
                : 'Connecting to the server…';
    },
    onWorld(message) {
      world.receive(message);
      sounds.receive(message);
      vitals.receive(message);
      inventory.receive(message);
      panel.hidden = false;
      start.root.visible = false;
      menu.hidden = true;
    },
  });
  settings.subscribe(({ music, effects, projectiles }) => {
    audio.setVolume('music', music);
    audio.setVolume('effects', effects);
    connection.showProjectiles(projectiles);
  });
  const actions = {
    step: connection.step,
    shoot(angle: number) {
      connection.shoot(angle);
      sounds.shoot();
    },
  };
  // The server then closes the connection, which brings the login form back.
  menu.querySelector('#logout')?.addEventListener('click', () => void request('logout'));
} catch (error) {
  console.error(error);
  status.textContent = 'The game could not start. Check that your browser supports WebGL.';
}
