import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  // The tests share one server, so they would see each other's players.
  workers: 1,
  // CI has no graphics card, and its slowest machines need twice as long as the others to draw.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: 'http://localhost:3100',
    viewport: { width: 1280, height: 720 },
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'pnpm start',
      env: { PORT: '3100', APP_VERSION: 'e2e', PGLITE_DIR: 'memory://' },
      url: 'http://localhost:3100/health',
    },
    {
      // The same game, but players enter the Outlands. See e2e/play.spec.ts.
      command: 'pnpm start',
      env: {
        PORT: '3102',
        APP_VERSION: 'e2e',
        PGLITE_DIR: 'memory://',
        START_LOCATION: 'outlands',
      },
      url: 'http://localhost:3102/health',
    },
    {
      // Here they enter a dungeon. See e2e/dungeon.spec.ts.
      command: 'pnpm start',
      env: {
        PORT: '3104',
        APP_VERSION: 'e2e',
        PGLITE_DIR: 'memory://',
        START_LOCATION: 'crypt',
      },
      url: 'http://localhost:3104/health',
    },
    {
      // The UI gallery is not part of the production build.
      command: 'pnpm --filter @damn/client dev --port 3101 --strictPort',
      url: 'http://localhost:3101/gallery.html',
    },
    {
      command: 'pnpm --filter @damn/demo preview --port 3103 --strictPort',
      url: 'http://localhost:3103/DAMN/',
    },
  ],
});
