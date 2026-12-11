// End-to-end walkthrough of the public site as a visitor, at the three sizes
// people use it: computer, tablet, phone. Runs against staging by default
// (read-only apart from this browser's own storage). See e2e/README.md.
import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.E2E_BASE_URL ?? 'https://oqupa-staging.web.app'

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  retries: process.env.CI ? 1 : 0,
  workers: 3,
  reporter: [['list']],
  outputDir: './e2e/.results',
  use: {
    baseURL,
    locale: 'es-PE',
    timezoneId: 'America/Lima',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // The installed Google Chrome (channel 'chrome'), so no browser download.
    { name: 'desktop', use: { channel: 'chrome', viewport: { width: 1440, height: 900 } } },
    {
      name: 'tablet',
      use: { channel: 'chrome', viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
    },
    {
      name: 'phone',
      use: {
        ...devices['iPhone 13'],
        // Chrome, not WebKit: same engine as the other two sizes.
        defaultBrowserType: 'chromium',
        channel: 'chrome',
        viewport: { width: 390, height: 844 },
      },
    },
    // Safari on an iPhone, for the UI-03 component checks only (Safari blurs
    // and focuses differently from Chrome). Uses Playwright's WebKit build:
    // `npx playwright install webkit` once.
    {
      name: 'webkit',
      testMatch: '**/components.e2e.ts',
      use: { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } },
    },
  ],
})
