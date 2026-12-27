import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4174',
    channel: 'chrome',
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [
    {
      name: 'public',
      testMatch: /nesstip\.spec\.js/,
      use: { baseURL: 'http://127.0.0.1:4174' }
    },
    {
      name: 'auth-flows',
      testMatch: /auth-flows\.spec\.js/,
      use: { baseURL: 'http://127.0.0.1:4175' }
    }
  ],
  webServer: [
    {
      command: 'node ./node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4174 --strictPort',
      url: 'http://127.0.0.1:4174',
      reuseExistingServer: true,
      timeout: 30_000
    },
    {
      name: 'Vite mock auth server',
      command: 'node ./node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4175 --strictPort',
      url: 'http://127.0.0.1:4175',
      reuseExistingServer: true,
      timeout: 30_000,
      env: {
        VITE_SUPABASE_URL: 'https://mock.supabase.co',
        VITE_SUPABASE_ANON_KEY: 'mock-anon-key-e2e-only'
      }
    }
  ]
});
