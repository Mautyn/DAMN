import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  use: { baseURL: 'http://localhost:3100', viewport: { width: 1280, height: 720 } },
  webServer: {
    command: 'pnpm start',
    env: { PORT: '3100', APP_VERSION: 'e2e' },
    url: 'http://localhost:3100/health',
  },
});
