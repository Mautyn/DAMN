import { fileURLToPath } from 'node:url';
import { Location } from '@damn/shared';
import { createApp } from './app.js';
import { openDatabase } from './db/open.js';

const port = Number(process.env.PORT ?? 3000);
// A server that cannot migrate must not start, so that the deployment rolls back.
const db = await openDatabase();
const app = createApp({
  db,
  // The same relative path works from src/ (dev) and dist/ (production).
  staticDir: process.env.STATIC_DIR ?? fileURLToPath(new URL('../../client/dist', import.meta.url)),
  version: process.env.APP_VERSION ?? 'dev',
  // The only way to the monsters until the well in town works. Used by the e2e tests.
  start: process.env.START_LOCATION === 'outlands' ? Location.outlands : Location.town,
});

app.server.listen(port, () => console.log(`Server running at http://localhost:${port}`));

let stopping = false;
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    void app
      .close()
      .then(() => db.close())
      .then(() => process.exit(0));
  });
}
