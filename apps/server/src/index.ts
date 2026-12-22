import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3000);
const app = createApp({
  // The same relative path works from src/ (dev) and dist/ (production).
  staticDir: process.env.STATIC_DIR ?? fileURLToPath(new URL('../../client/dist', import.meta.url)),
  version: process.env.APP_VERSION ?? 'dev',
});

app.server.listen(port, () => console.log(`Server running at http://localhost:${port}`));

let stopping = false;
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    void app.close().then(() => process.exit(0));
  });
}
