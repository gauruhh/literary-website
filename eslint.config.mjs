import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "next-env.d.ts",
    "messages/*.d.json.ts",
  ]),
  // sharp and pdf.js are server-only (Phase 3 M5 checkpoint 2): imported only by the image
  // pipeline and the PDF worker, which are reached through `server-only` modules.
  {
    files: ["**/*.{ts,tsx,mjs,js}"],
    ignores: [
      "src/lib/media/image-core.ts",
      "src/lib/media/pdf/inspect-core.mjs",
      "src/lib/media/pdf/worker.mjs",
      // The reader draws PDF pages (plan D1: "page rendering in the reader (lazy)"); loaded
      // only by dynamic import when a PDF page is shown. Canvas only, no scripting.
      "src/features/manga/reader/pdf-render.ts",
      // The sharing cards (a `server-only` module) and the script that makes the logo files.
      "src/lib/share/card.ts",
      "scripts/brand-assets.mjs",
      // Node script that writes placeholder files for the owner acceptance session.
      "scripts/acceptance/**",
      "**/*.test.ts",
      "tests/**",
      "e2e-auth/**",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["sharp", "pdfjs-dist", "pdfjs-dist/*"],
              message: "Server-only: use src/lib/media/image.ts or src/lib/media/pdf/inspect.ts.",
            },
          ],
        },
      ],
    },
  },
  // Node scripts report progress on stdout.
  { files: ["scripts/**"], rules: { "no-console": "off" } },
]);

export default eslintConfig;
