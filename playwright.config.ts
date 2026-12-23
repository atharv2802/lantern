import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'test',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  workers: 4,
  webServer: {
    command:
      'npx vite build --mode demo --outDir dist-test && npx vite preview --outDir dist-test --host 127.0.0.1 --port 5196 --strictPort',
    url: 'http://127.0.0.1:5196',
    reuseExistingServer: false,
  },
  use: {
    actionTimeout: 10000,
    channel: 'chrome',
    baseURL: 'http://127.0.0.1:5196',
    timezoneId: 'Asia/Kolkata',
  },
})
