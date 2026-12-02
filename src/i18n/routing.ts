import { defineRouting } from "next-intl/routing";

/**
 * Interface locales (ADR-017). Nepali is the default; both locales are always prefixed
 * (`/ne/...`, `/en/...`). Browser language detection is disabled so first-time visitors
 * always land on Nepali, as decided by the owner.
 */
export const routing = defineRouting({
  locales: ["ne", "en"],
  defaultLocale: "ne",
  localePrefix: "always",
  localeDetection: false,
});

export type AppLocale = (typeof routing.locales)[number];
