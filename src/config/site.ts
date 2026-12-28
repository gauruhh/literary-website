/**
 * Site identity (approved by the owner, 2026-12-28). The site's and the author's names are
 * written in English letters in both languages.
 */
export const siteConfig = {
  name: "Gauruh",
  author: "Gaurab Subedi",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
} as const;

/**
 * The name the Author Studio shows in its tab titles and in the authenticator app. The branding
 * covers the reader-facing site only; the Studio stays as it was until the owner decides.
 */
export const studioSiteName = "Untitled";

/**
 * The author's own pages elsewhere, in the order they are shown. Their addresses are private
 * settings of the server and never written here (features/elsewhere/destinations.ts).
 */
export const SOCIAL = ["facebook", "x", "whatsapp", "instagram"] as const;
export type SocialKey = (typeof SOCIAL)[number];
export const isSocialKey = (value: string): value is SocialKey =>
  (SOCIAL as readonly string[]).includes(value);
