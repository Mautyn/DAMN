import { Location } from '@damn/shared';
import { startServer } from './server.js';
import { LocalWebSocket } from './ws.js';

const LOCK_TIMEOUT_MS = 3000;

/** Resolves to false when another tab has the demo open. Two of them would break the database. */
function lockDatabase(): Promise<boolean> {
  return new Promise((resolve) => {
    // A page that has just been refreshed may still hold the lock for a moment.
    const signal = AbortSignal.timeout(LOCK_TIMEOUT_MS);
    navigator.locks
      .request('damn-demo', { signal }, () => {
        resolve(true);
        // Held until the tab is closed.
        return new Promise(() => undefined);
      })
      .catch(() => resolve(false));
  });
}

const status = document.querySelector<HTMLElement>('#status');
if (!status) throw new Error('Missing #status element');

try {
  status.textContent = 'Loading the demo…';
  if (await lockDatabase()) {
    // The way to the monsters until the well in town works.
    const outlands = new URLSearchParams(location.search).get('start') === 'outlands';
    const { server, fetch } = await startServer(outlands ? Location.outlands : Location.town);

    LocalWebSocket.server = server;
    const realFetch = window.fetch.bind(window);
    Object.assign(window, {
      WebSocket: LocalWebSocket,
      fetch: (input: RequestInfo | URL, init?: RequestInit) =>
        typeof input === 'string' && input.startsWith('/api/')
          ? fetch(input, init)
          : realFetch(input, init),
    });

    const note = document.createElement('p');
    note.id = 'demo-note';
    note.textContent = 'Demo: you play alone, and your characters are kept only in this browser.';
    document.querySelector('#logout')?.replaceWith(note);
    await import('../../client/src/main.js');
  } else {
    status.textContent = 'The demo is open in another tab. Close it and refresh this page.';
  }
} catch (error) {
  console.error(error);
  status.textContent = 'The demo could not start. It needs a browser that may store data.';
}
