// Writes the two account emails (supabase/templates/*.html) from the layout of every
// Gauruh email (src/lib/mail/layout.ts), so they stay alike:
//   node scripts/email-templates.mjs          writes them
//   node scripts/email-templates.mjs --check  fails when a committed file differs (the year aside)
// Supabase Auth fills in {{ … }} (Go templates). The links are exactly the ones the site has
// used since Phase 5 C1: /auth/confirm checks `next` again before going anywhere.
// Written for email programs: tables, inline styles, web-safe fonts, one small picture that is
// decoration only. The reader's language is the one stored at registration (Nepali otherwise).
// The year cannot be computed by Supabase's templates: this script writes the current one, so run
// it again each January (docs/runbooks/gauruh-email-setup.md).
import { readFileSync, writeFileSync } from "node:fs";
import { FALLBACK, layout, TAGLINE } from "../src/lib/mail/layout.ts";

const SANS = "Arial,Helvetica,'Noto Sans Devanagari',sans-serif";
const YEAR = new Date().getFullYear();

const EMAILS = {
  confirmation: {
    type: "signup",
    en: {
      preview: "Confirm your email address to finish setting up your reader account.",
      title: "Welcome to Gauruh",
      body: "Thank you for joining Gauruh. Please confirm your email address to finish setting up your reader account.",
      button: "Confirm email address",
      note: "If you didn’t create this account, you can safely ignore this email.",
    },
    ne: {
      preview: "पाठक खाता तयार गर्न आफ्नो इमेल ठेगाना पुष्टि गर्नुहोस्।",
      title: "Gauruh मा स्वागत छ",
      body: "Gauruh मा सामेल हुनुभएकोमा धन्यवाद। पाठक खाता तयार गर्न कृपया आफ्नो इमेल ठेगाना पुष्टि गर्नुहोस्।",
      button: "इमेल ठेगाना पुष्टि गर्नुहोस्",
      note: "तपाईंले यो खाता बनाउनुभएको होइन भने यो इमेल ढुक्कसँग बेवास्ता गर्न सक्नुहुन्छ।",
    },
  },
  recovery: {
    type: "recovery",
    en: {
      preview: "Choose a new password for your reader account.",
      title: "Reset your password",
      body: "We received a request to reset your Gauruh password. Use the button below to choose a new one.",
      button: "Reset password",
      note: "If you didn’t request this, you can ignore this email. Your password will stay the same.",
    },
    ne: {
      preview: "आफ्नो पाठक खाताका लागि नयाँ पासवर्ड रोज्नुहोस्।",
      title: "पासवर्ड रिसेट गर्नुहोस्",
      body: "तपाईंको Gauruh पासवर्ड रिसेट गर्ने अनुरोध आएको छ। नयाँ पासवर्ड रोज्न तलको बटन थिच्नुहोस्।",
      button: "पासवर्ड रिसेट गर्नुहोस्",
      note: "तपाईंले यो माग्नुभएको होइन भने यो इमेल बेवास्ता गर्न सक्नुहुन्छ। तपाईंको पासवर्ड परिवर्तन हुँदैन।",
    },
  },
};

// `printf` turns a missing language into text, so the comparison can never fail.
// (Go's own `…` quotes: the condition also stands inside an attribute.)
const ENGLISH = "{{ if eq (printf `%v` .Data.locale) `en` }}";
const either = (pick) => `${ENGLISH}${pick("en")}{{ else }}${pick("ne")}{{ end }}`;

function email({ type, en, ne }) {
  const words = { en, ne };
  const t = (key) => either((lang) => words[lang][key]);
  const link = `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=${type}&next={{ .RedirectTo | urlquery }}`;
  return layout({
    lang: either((lang) => lang),
    title: t("title"),
    preview: t("preview"),
    tagline: either((lang) => TAGLINE[lang]),
    site: "{{ .SiteURL }}",
    body: `<p style="margin:13px 0 0;max-width:312px;font:17px/25px ${SANS};color:#292620">${t("body")}</p>`,
    link: { href: link, button: t("button"), fallback: either((lang) => FALLBACK[lang]) },
    note: t("note"),
    year: YEAR,
  });
}

let differs = false;
for (const [name, content] of Object.entries(EMAILS)) {
  const path = `supabase/templates/${name}.html`;
  const html = email(content);
  if (process.argv.includes("--check")) {
    const written = readFileSync(path, "utf8")
      .replaceAll("\r\n", "\n")
      .replace(/© \d{4}/, `© ${YEAR}`);
    if (written !== html) {
      differs = true;
      console.error(`${path} is not what this script writes.`);
    }
  } else writeFileSync(path, html);
}
if (differs) process.exit(1);
