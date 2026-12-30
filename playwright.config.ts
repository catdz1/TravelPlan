import { defineConfig } from "@playwright/test";

import { randomBytes } from "node:crypto";

// Mỗi lượt chạy có khóa riêng, chỉ truyền vào máy chủ và worker kiểm thử.
process.env.JWT_ACCESS_SECRET = process.env.PW_ACCESS_KEY ??= randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET = process.env.PW_REFRESH_KEY ??= randomBytes(32).toString("hex");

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
    command: "node --import ./tests/fixtures/session.mjs node_modules/next/dist/bin/next start -H 127.0.0.1",
    env: { DATABASE_URL: "postgresql://127.0.0.1:1/playwright", APP_URL: baseURL },
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
