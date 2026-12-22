import { createPlan } from '../../server/src/plan.js';
import { callApi } from './api.js';
import { openDatabase, openDemoAccount, type Save } from './database.js';
import { lock, replaceFetch } from './page.js';
import { openStorage } from './storage.js';

/** The page at /plan, saved apart from the game so that both can be open at once. */
const NAME = 'damn-demo-plan';

const status = document.querySelector<HTMLElement>('#status');
const note = document.querySelector<HTMLElement>('#note');
if (!status || !note) throw new Error('Missing #status or #note element');

try {
  if (await lock(NAME)) {
    const storage = await openStorage<Save>(NAME);
    const { db, dump } = await openDatabase(await storage.read());
    const session = await openDemoAccount(db);
    const plan = createPlan(db, async () => session);
    replaceFetch(async (path, init) => {
      const response = await callApi(plan.handle, path, init);
      if (init?.method === 'POST') {
        const save = await dump();
        if (save) await storage.write(save);
      }
      return response;
    });
    note.textContent = 'Demo: only you see what you suggest here, and only in this browser.';
    await import('../../client/src/plan.js');
  } else {
    status.textContent = 'The plan is open in another tab. Close it and refresh this page.';
  }
} catch (error) {
  console.error(error);
  status.textContent = 'The plan could not load. It needs a browser that may store data.';
}
