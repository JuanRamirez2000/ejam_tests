// playwright.config.js
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testMatch: "bugmd-funnel.test.js",
  timeout: 30000,
  retries: 1,
  reporter: "list",

  use: {
    headless: false,
    channel: "chrome",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    extraHTTPHeaders: {
      "Accept-Language": "en-US,en;q=0.9",
    },
    viewport: { width: 1280, height: 720 },
    locale: "en-US",
  },

  projects: [
    {
      name: "Desktop Chrome",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "Mobile Safari",
      use: { ...devices["iPhone 14"] },
    },
    {
      name: "Mobile Chrome",
      use: { ...devices["Pixel 7"] },
    },
  ],
});
