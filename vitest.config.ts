module.exports = {
  resolve: { alias: { "@": __dirname + "/src" } },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    exclude: ["tests/e2e/**", "**/node_modules/**", ".next/**", "output/**"],
    unstubGlobals: true,
    restoreMocks: true,
  },
} satisfies import("vitest/config").ViteUserConfig;
