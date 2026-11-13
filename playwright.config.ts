import { defineConfig, devices } from "@playwright/test";

/**
 * Teste E2E (Playwright) — vezi docs/testing.md.
 *
 * Implicit pornește frontend-ul (Vite) cu MSW activ, deci testele merg fără backend și fără DB.
 * Pentru a rula pe un mediu deja pornit (ex. API real local sau mediul de test):
 *   E2E_BASE_URL=https://... npm run test:e2e
 */
const PORT = 5173;
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  reporter: isCI
    ? [["github"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "ro-RO",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile-chrome",
      testMatch: "**/video-join.mobile.spec.ts",
      use: { ...devices["Pixel 7"] },
    },
    {
      name: "mobile-webkit",
      testMatch: "**/video-join.mobile.spec.ts",
      use: { ...devices["iPhone 13"], browserName: "chromium" },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run dev:web",
        url: baseURL,
        reuseExistingServer: !isCI,
        timeout: 120_000,
        env: { VITE_ENABLE_MSW: "true" },
      },
});
