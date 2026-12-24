import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.E2E_PORT ?? 3217)
const baseURL = 'http://127.0.0.1:' + port
const ci = !!process.env.CI

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    locale: 'en-GB',
    timezoneId: 'Europe/Vienna',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // Empty Supabase variables win over .env.local, so the suite always runs in demo mode.
    command: `npm run build && npm run start -- --hostname 127.0.0.1 --port ${port}`,
    url: baseURL,
    timeout: 300_000,
    reuseExistingServer: false,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: '',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
      NEXT_PUBLIC_SENTRY_DSN: '',
      // The consent test intercepts both scripts on localhost.
      NEXT_PUBLIC_VERCEL_ANALYTICS: 'true',
      IVENTZ_AI_PROVIDER: 'off',
      IVENTZ_PREVIEW: 'true',
      NEXT_TELEMETRY_DISABLED: '1',
    },
  },
})
