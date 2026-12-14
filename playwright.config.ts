import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60000,
  use: { baseURL: 'http://127.0.0.1:4321', ...devices['Desktop Chrome'], ...(process.env['PLAYWRIGHT_CHANNEL'] ? { channel: process.env['PLAYWRIGHT_CHANNEL'] } : {}) },
  webServer: [{
    command: 'node server/index.mjs',
    env: { PORT: '4301', DATA_FILE: '.local/e2e-community.json', IDENTITY_SECRET: 'e2e-only-not-a-production-secret-123456789', ALLOWED_ORIGINS: 'http://127.0.0.1:4321' },
    url: 'http://127.0.0.1:4301/api/state',
    reuseExistingServer: false,
  }, {
    command: 'npm start -- --port 4321 --host 127.0.0.1 --proxy-config e2e/proxy.json',
    url: 'http://127.0.0.1:4321',
    reuseExistingServer: false,
    timeout: 120000,
  }],
});
