import { defineConfig } from "@playwright/test";

const db = new URL(process.env.DATABASE_URL || "about:blank");
const baseURL = process.env.APP_URL;
if (db.protocol !== "postgresql:" || db.hostname !== "127.0.0.1" || db.pathname !== "/travelplan_test" ||
    !db.port || db.search || db.hash || db.username !== "qa" || !process.env.E2E_REAL_RUN ||
    baseURL !== "http://127.0.0.1:" + process.env.E2E_REAL_PORT) {
  throw new Error("Chạy bằng npm run test:e2e:real với PostgreSQL tạm.");
}

export default defineConfig({
  testDir: "./tests/e2e-real",
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  outputDir: "test-results/real",
  use: { baseURL, browserName: "chromium", locale: "vi-VN", timezoneId: "Asia/Ho_Chi_Minh",
    serviceWorkers: "block", trace: "off", screenshot: "off", video: "off" },
});
