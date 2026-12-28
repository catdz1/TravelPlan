import { defineConfig } from "@playwright/test";

// Dùng cùng PORT với next start khi cổng mặc định đang chạy máy chủ phát triển.
const baseURL = "http://127.0.0.1:" + (process.env.PORT || "3000");

export default defineConfig({
  testDir: "./tests/e2e",
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    locale: "vi-VN",
    timezoneId: "Asia/Ho_Chi_Minh",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    serviceWorkers: "block",
  },
  projects: [{
    name: "chromium",
    use: {
      browserName: "chromium",
      launchOptions: { args: ["--enable-unsafe-swiftshader"] },
    },
  }],
  webServer: {
    command: "npm run start",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
