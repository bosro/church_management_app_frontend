import { defineConfig, devices } from '@playwright/test';
import { activeRoles, authFile, env, RoleName } from './lib/env';

const uiRoles = activeRoles.filter((r) => r !== undefined) as RoleName[];

export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 2,                 // be gentle with the live server
  retries: 1,                 // a retry filters out one-off network blips
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'reports/html' }]],
  globalSetup: './lib/global-setup.ts',
  globalTeardown: './lib/global-teardown.ts',
  use: {
    baseURL: env.baseUrl,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome'],
  },
  projects: [
    // 1) log in once per role through the real sign-in form, save the sessions
    { name: 'setup', testMatch: /auth\.setup\.ts/ },

    // 2) backend checks (no browser needed)
    { name: 'api', testMatch: /tests\/api\/.*\.spec\.ts/, dependencies: ['setup'] },

    // 3) logged-out visitors: public pages, SEO, redirects
    { name: 'public', testMatch: /tests\/public\/.*\.spec\.ts/, dependencies: ['setup'], metadata: { role: 'anon' } },

    // 4) every route, once per role
    ...uiRoles.map((role) => ({
      name: `ui-${role}`,
      testMatch: /tests\/ui\/.*\.spec\.ts/,
      dependencies: ['setup'],
      metadata: { role },
      use: { storageState: authFile(role) },
    })),
  ],
});
