import { defineConfig, devices } from '@playwright/test';

const UI_BASE_URL = process.env.UI_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:5173';
const API_BASE_URL = process.env.API_BASE_URL || process.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

/**
 * The evaluator starts the UI and API itself, so `webServer` is OFF by default.
 * For local convenience only: PW_START_SERVERS=1 npm test starts both.
 */
const startServers = process.env.PW_START_SERVERS === '1';

export default defineConfig({
  testDir: './e2e',
  // Tests share one warehouse; running them one at a time keeps them independent and repeatable.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: [
    ['list'],
    ['json', { outputFile: process.env.PLAYWRIGHT_JSON_OUTPUT_FILE || 'test-results/results.json' }],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
  ],
  use: {
    baseURL: UI_BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // Setup runs first against a freshly started dev server, so give the cold first page load room.
    { name: 'setup', testMatch: /auth\.setup\.ts/, timeout: 120_000 },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['setup'],
      testIgnore: /mobile\.spec\.ts/,
    },
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'] },
      dependencies: ['setup'],
      testMatch: /mobile\.spec\.ts/,
    },
  ],
  webServer: startServers
    ? [
        {
          command: 'python manage.py runserver 127.0.0.1:8000 --noreload',
          cwd: process.env.API_DIR || '../wms-api',
          url: `${API_BASE_URL}/health/`,
          reuseExistingServer: true,
          timeout: 60_000,
        },
        { command: 'npm start', url: UI_BASE_URL, reuseExistingServer: true, timeout: 60_000 },
      ]
    : undefined,
});
