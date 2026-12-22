import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  // The tests share one server, so they would see each other's players.
  workers: 1,
  use: { baseURL: 'http://localhost:3100', viewport: { width: 1280, height: 720 } },
  webServer: [
    {
      command: 'pnpm start',
      env: { PORT: '3100', APP_VERSION: 'e2e', PGLITE_DIR: 'memory://' },
      url: 'http://localhost:3100/health',
    },
    {
      // The UI gallery is not part of the production build.
      command: 'pnpm --filter @damn/client dev --port 3101 --strictPort',
      url: 'http://localhost:3101/gallery.html',
    },
  ],
});
