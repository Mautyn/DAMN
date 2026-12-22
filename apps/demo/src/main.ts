import { lock, replaceFetch } from './page.js';
import { startServer } from './server.js';
import { LocalWebSocket } from './ws.js';

const status = document.querySelector<HTMLElement>('#status');
if (!status) throw new Error('Missing #status element');

try {
  status.textContent = 'Loading the demo…';
  if (await lock('damn-demo')) {
    const { server, fetch } = await startServer();

    LocalWebSocket.server = server;
    Object.assign(window, { WebSocket: LocalWebSocket });
    replaceFetch(fetch);

    const note = document.createElement('p');
    note.id = 'demo-note';
    note.textContent = 'Demo: you play alone, saved only in this browser.';
    document.querySelector('#logout')?.replaceWith(note);
    document.querySelector('#menu-account')?.remove();
    await import('../../client/src/main.js');
  } else {
    status.textContent = 'The demo is open in another tab. Close it and refresh this page.';
  }
} catch (error) {
  console.error(error);
  status.textContent = 'The demo could not start. It needs a browser that may store data.';
}
