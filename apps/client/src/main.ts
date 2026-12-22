import { Application } from 'pixi.js';
import { loadAtlas } from './atlas.js';
import { connect } from './connection.js';
import { createStartScene } from './startScene.js';

const status = document.querySelector<HTMLElement>('#status');
if (!status) throw new Error('Brak elementu #status');

try {
  const app = new Application();
  await app.init({ background: '#120e1a', resizeTo: window, antialias: false, roundPixels: true });
  document.body.prepend(app.canvas);

  const scene = createStartScene(await loadAtlas());
  app.stage.addChild(scene.root);
  scene.resize(app.screen.width, app.screen.height);
  app.renderer.on('resize', () => scene.resize(app.screen.width, app.screen.height));
  app.ticker.add(({ lastTime }) => scene.update(lastTime / 1000));

  connect((state) => {
    scene.setOnline(state.kind === 'online');
    status.textContent =
      state.kind === 'online'
        ? `Gra powstaje. Połączonych: ${state.count}`
        : state.kind === 'outdated'
          ? 'Jest nowa wersja gry. Odśwież stronę.'
          : 'Łączenie z serwerem…';
  });
} catch (error) {
  console.error(error);
  status.textContent = 'Nie udało się uruchomić gry. Sprawdź, czy przeglądarka obsługuje WebGL.';
}
