import { defineConfig, devices } from '@playwright/test';

const port = process.env.PLAYWRIGHT_PORT || '3100';
const baseURL = process.env.E2E_BASE_URL || `http://127.0.0.1:${port}`;
const useExternalServer =
  Boolean(process.env.E2E_BASE_URL) && process.env.E2E_START_SERVER !== '1';

const resolvedChannel =
  process.env.PLAYWRIGHT_CHANNEL !== undefined
    ? process.env.PLAYWRIGHT_CHANNEL.trim() || undefined
    : process.platform === 'win32'
      ? 'msedge'
      : undefined;

function buildWebServerEnv(serverBaseUrl: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === 'string') {
      env[key] = value;
    }
  }

  env.APP_ENV = env.APP_ENV || 'staging';
  env.APP_BASE_URL = env.APP_BASE_URL || serverBaseUrl;
  env.NEXT_PUBLIC_SUPABASE_URL =
    env.NEXT_PUBLIC_SUPABASE_URL || 'https://dummy-staging.supabase.co';
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY =
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    'dummy-anon-key-for-playwright-staging';
  env.DATABASE_URL =
    env.DATABASE_URL ||
    'postgresql://postgres:postgres@127.0.0.1:54322/postgres?backoff=0';
  env.PAYMENT_DRIVER = env.PAYMENT_DRIVER || 'simulator';
  env.WHATSAPP_DRIVER = env.WHATSAPP_DRIVER || 'mock_preview';
  env.RATE_LIMIT_DRIVER = env.RATE_LIMIT_DRIVER || 'memory';
  env.TURNSTILE_ENABLED = env.TURNSTILE_ENABLED || 'false';
  env.CRON_SECRET =
    env.CRON_SECRET ||
    'staging-cron-secret-0123456789abcdef0123456789abcdef';

  return env;
}

const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [['list']],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(resolvedChannel ? { channel: resolvedChannel } : {}),
      },
    },
  ],
  ...(useExternalServer
    ? {}
    : {
        webServer: {
          command: `${npmBin} run start -- -p ${port}`,
          url: baseURL,
          reuseExistingServer: !process.env.CI,
          timeout: 60_000,
          env: buildWebServerEnv(baseURL),
        },
      }),
});
