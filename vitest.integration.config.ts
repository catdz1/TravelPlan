module.exports = {
  resolve: { alias: { "@": __dirname + "/src" } },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    testTimeout: 15000,
    hookTimeout: 15000,
    restoreMocks: true,
  },
} satisfies import("vitest/config").ViteUserConfig;
