import type { AppLocale } from "@/i18n/routing";

/**
 * Site identity. The name is UNDECIDED (REQUIREMENTS.md §8). The values below are
 * deliberately generic placeholders and are shown with a "placeholder name" marker in the UI.
 * Change them here once the owner chooses a name.
 */
export const siteConfig = {
  name: { ne: "शीर्षक बाँकी", en: "Untitled" } satisfies Record<AppLocale, string>,
  nameIsPlaceholder: true,
  /** The footer's copyright year (the approved specimen). */
  copyrightYear: 2026,
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
} as const;
