import { defineConfig, devices } from '@playwright/test';

// Self-contained, disposable target. Never reads deployment credentials.
export default defineConfig({
  testDir: './tests/e2e',
  // release: anonymous boundaries · authenticated: RV-4 synthetic sessions and mobile regression.
  testMatch: ['release.spec.mjs', 'authenticated.spec.mjs', 'nara-handoff.spec.mjs'],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45000,
  outputDir: 'reports/release/browser-artifacts',
  reporter: [['list'], ['json', { outputFile: 'reports/release/e2e.json' }], ['html', { outputFolder: 'reports/release/browser-report', open: 'never' }]],
  use: { baseURL: 'http://127.0.0.1:3295', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'android', use: { ...devices['Pixel 7'] } },
    { name: 'iphone-webkit', use: { ...devices['iPhone 13'] } },
  ],
  webServer: {
    command: 'node scripts/release-fixture-server.mjs',
    url: 'http://127.0.0.1:3295/login',
    reuseExistingServer: false,
    timeout: 600000,
  },
});
