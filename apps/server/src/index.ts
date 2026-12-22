import { fileURLToPath } from 'node:url';
import { Location } from '@damn/shared';
import { createApp } from './app.js';
import { openDatabase } from './db/open.js';
import { createMailer } from './mailer.js';

const mailer = createMailer();
const port = Number(process.env.PORT ?? 3000);
// A server that cannot migrate must not start, so that the deployment rolls back.
const db = await openDatabase();
const app = createApp({
  db,
  mailer,
  // The same relative path works from src/ (dev) and dist/ (production).
  staticDir: process.env.STATIC_DIR ?? fileURLToPath(new URL('../../client/dist', import.meta.url)),
  version: process.env.APP_VERSION ?? 'dev',
  // Lets the e2e tests start next to the monsters, and anyone look at a dungeon.
  start: Location[process.env.START_LOCATION as keyof typeof Location] ?? Location.town,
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
