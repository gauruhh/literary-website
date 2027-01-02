import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** Tests that need a throwaway database (scripts/db/copy-chain.sh); never part of `npm test`. */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { environment: "node", include: ["tests/db/**/*.test.ts"] },
});
