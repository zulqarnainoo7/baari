import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const rootEnv = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const URL_UNDER_TEST = 'http://localhost:4300';
export const MAIL_PORT = 4325;

/** The same "_test" database that the API tests use, so your own shop is never touched. */
function testDatabase(): string {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  if (!process.env.DATABASE_URL) throw new Error('Run "npm run setup" first.');
  const url = new URL(process.env.DATABASE_URL);
  url.pathname += '_test';
  return url.href;
}

/** Starts the finished app the way a server would, on its own port. */
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  use: { baseURL: URL_UNDER_TEST, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: devices['Desktop Chrome'] }],
  webServer: {
    command: 'npm start --prefix ../..',
    url: `${URL_UNDER_TEST}/api/config`,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: testDatabase(),
      PORT: '4300',
      PUBLIC_URL: URL_UNDER_TEST,
      SMTP_URL: `smtp://127.0.0.1:${MAIL_PORT}`,
      MAIL_FROM: 'Baari <baari@example.com>',
    },
  },
});
