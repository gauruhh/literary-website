import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "tests/unit/**/*.test.ts"],
    exclude: ["e2e/**", "node_modules/**"],
    // Coverage (TESTING.md section 1; measured since 2026-12-13, owner-approved provider).
    // Every source file is included, tested or not, so untested code counts as 0%; only test
    // files themselves are left out. scripts/coverage-report.mjs reports the requirement's own
    // scope (src/lib/** and src/features/**/{schema,actions}.ts) against the 80% target.
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}"],
      reporter: ["text-summary", "json-summary", "json"],
      reportsDirectory: "./coverage",
    },
  },
});
