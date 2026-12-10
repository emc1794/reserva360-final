// @ts-check
"use strict";
/**
 * Playwright – UI/E2E de Reserva360 (test-strategy §5.4).
 * Sin webServer global: cada test levanta su propia pila aislada (tests/ui/fixtures.js),
 * porque los datos están en memoria y no hay endpoint de reset (D-11).
 * Solo Chromium (Q-08).
 */
const { defineConfig, devices } = require("@playwright/test");

const CI = !!process.env.CI;

module.exports = defineConfig({
  testDir: "tests/ui",
  testMatch: "**/*.spec.js",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  outputDir: "test-results/ui",
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report", open: "never" }],
    ["junit", { outputFile: "test-results/ui-junit.xml" }]
  ],
  use: {
    locale: "es-ES",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure"
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }]
});
