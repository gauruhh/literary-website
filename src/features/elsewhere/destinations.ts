import "server-only";
import type { SocialKey } from "@/config/site";

/**
 * The author's pages elsewhere. Their addresses are private settings of the server (owner,
 * 2026-12-28): never in the code, which is public, nor in a page, a script or metadata. Each is
 * accepted only in the exact form of its own service, so a wrong setting can never turn the
 * redirect into a way to another site. WhatsApp: only a channel, never a phone number or a chat.
 */
const ALLOWED: Record<SocialKey, { setting: string; form: RegExp }> = {
  facebook: {
    setting: "SOCIAL_FACEBOOK_URL",
    form: /^https:\/\/www\.facebook\.com\/(?:share\/)?[A-Za-z0-9.]{3,60}\/?$/,
  },
  x: { setting: "SOCIAL_X_URL", form: /^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}$/ },
  whatsapp: {
    setting: "SOCIAL_WHATSAPP_URL",
    form: /^https:\/\/(?:www\.)?whatsapp\.com\/channel\/[A-Za-z0-9]{10,40}$/,
  },
  instagram: {
    setting: "SOCIAL_INSTAGRAM_URL",
    form: /^https:\/\/www\.instagram\.com\/[A-Za-z0-9_.]{1,30}\/?$/,
  },
};

/** The address of one page, or null while its setting is missing or not of the right form. */
export function destinationOf(
  key: SocialKey,
  source: Readonly<Record<string, string | undefined>> = process.env,
): string | null {
  const { setting, form } = ALLOWED[key];
  const value = source[setting]?.trim() ?? "";
  return form.test(value) ? value : null;
}
