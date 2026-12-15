import { defineConfig, devices } from "@playwright/test";
import { getE2EWorkers } from "./playwright-workers";

const APP_PORT = 8095;
const APP_BASE_URL = `http://localhost:${APP_PORT}`;

export default defineConfig({
  testDir: ".",
  testMatch: [
    "app.spec.ts",
    "automation.spec.ts",
    "navigation.spec.ts",
    "navigation-feedback.spec.ts",
    "navigation-settings.spec.ts",
    "onboarding.spec.ts",
  ],

  timeout: 60_000,
  expect: { timeout: 15_000 },

  retries: process.env.CI ? 1 : 0,
  fullyParallel: true,
  workers: getE2EWorkers(),

  outputDir: "test-results/app",
  reporter: [["list"], ["blob", { outputDir: "reports/app" }]],

  use: {
    baseURL: APP_BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "on-first-retry",
  },

  projects: [
    ...(process.env.HA_NAVIGATION_FIREFOX
      ? [
          {
            name: "firefox",
            testMatch: [
              "navigation.spec.ts",
              "navigation-feedback.spec.ts",
              "navigation-settings.spec.ts",
            ],
            use: { ...devices["Desktop Firefox"] },
          },
        ]
      : []),
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile-chrome",
      use: { ...devices["Pixel 7"] },
    },
  ],

  webServer: {
    command: process.env.CI
      ? `npx serve test/e2e/app/dist -p ${APP_PORT} --no-clipboard -s -c ../serve.json`
      : `./node_modules/.bin/gulp build-e2e-test-app && npx serve test/e2e/app/dist -p ${APP_PORT} --no-clipboard -s -c ../serve.json`,
    url: APP_BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: process.env.CI ? 30_000 : 600_000,
    cwd:
      process.env.GITHUB_WORKSPACE ??
      new URL("../..", import.meta.url).pathname,
    stdout: "pipe",
    stderr: "pipe",
  },
});
