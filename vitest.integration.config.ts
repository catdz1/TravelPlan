module.exports = {
  resolve: { alias: { "@": __dirname + "/src" } },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    // Các file dùng chung schema public. Chờ afterEach dọn dữ liệu trước khi file khác đọc toàn bộ danh mục.
    fileParallelism: false,
    testTimeout: 15000,
    hookTimeout: 15000,
    restoreMocks: true,
  },
} satisfies import("vitest/config").ViteUserConfig;
