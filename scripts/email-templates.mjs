// Writes the two account emails (supabase/templates/*.html) from one layout, so they stay alike:
//   node scripts/email-templates.mjs          writes them
//   node scripts/email-templates.mjs --check  fails when a committed file differs (the year aside)
// Supabase Auth fills in {{ … }} (Go templates). The links are exactly the ones the site has
// used since Phase 5 C1: /auth/confirm checks `next` again before going anywhere.
// Written for email programs: tables, inline styles, web-safe fonts, one small picture that is
// decoration only. The reader's language is the one stored at registration (Nepali otherwise).
// The year cannot be computed by Supabase's templates: this script writes the current one, so run
// it again each January (docs/runbooks/gauruh-email-setup.md).
import { readFileSync, writeFileSync } from "node:fs";

const SERIF = "Gelasio,Georgia,'Noto Serif Devanagari','Times New Roman',serif";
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
const SHARED = {
  en: {
    tagline: `<em>An independent literary space.</em>`,
    fallback: "If the button does not work, copy this address into your browser:",
  },
  ne: {
    tagline: "एक स्वतन्त्र साहित्यिक स्थान।",
    fallback: "बटनले काम गरेन भने यो ठेगाना आफ्नो ब्राउजरमा राख्नुहोस्:",
  },
};

// `printf` turns a missing language into text, so the comparison can never fail.
// (Go's own `…` quotes: the condition also stands inside an attribute.)
const ENGLISH = "{{ if eq (printf `%v` .Data.locale) `en` }}";
const either = (pick) => `${ENGLISH}${pick("en")}{{ else }}${pick("ne")}{{ end }}`;

function email({ type, en, ne }) {
  const words = { en: { ...SHARED.en, ...en }, ne: { ...SHARED.ne, ...ne } };
  const t = (key) => either((lang) => words[lang][key]);
  const link = `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=${type}&next={{ .RedirectTo | urlquery }}`;
  return `<!doctype html>
<html lang="${either((lang) => lang)}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light only" />
<meta name="supported-color-schemes" content="light only" />
<title>${t("title")}</title>
</head>
<body style="margin:0;padding:0;background:#f7f4ec;color:#292620">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${t("preview")}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f7f4ec" style="background:#f7f4ec">
<tr><td align="center">
<table role="presentation" width="420" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:420px">
<tr><td align="center" style="padding:31px 32px 0">
<img src="{{ .SiteURL }}/brand/gauruh-smiley.png" width="48" height="48" alt="" style="display:block;border:0" />
<p lang="en" style="margin:9px 0 0;font:italic 33px/40px ${SERIF};color:#292620">Gauruh</p>
<p style="margin:3px 0 0;font:15px/22px ${SERIF};color:#685f56">${t("tagline")}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:21px"><tr><td width="40" height="2" bgcolor="#ff0018" style="width:40px;height:2px;font-size:0;line-height:0;background:#ff0018">&nbsp;</td></tr></table>
</td></tr>
<tr><td align="left" style="padding:34px 32px 0">
<h1 style="margin:0;font:400 29px/36px ${SERIF};color:#292620">${t("title")}</h1>
<p style="margin:13px 0 0;max-width:312px;font:17px/25px ${SANS};color:#292620">${t("body")}</p>
</td></tr>
<tr><td style="padding:26px 32px 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#292620" style="background:#292620;border-radius:5px">
<a href="${link}" style="display:block;padding:14px 16px;font:bold 17px/24px ${SANS};color:#f7f4ec;text-decoration:none">${t("button")}</a>
</td></tr></table>
</td></tr>
<tr><td align="left" style="padding:26px 32px 0">
<p style="margin:0;max-width:304px;font:15px/22px ${SANS};color:#685f56">${t("note")}</p>
<p style="margin:16px 0 0;font:13px/19px ${SANS};color:#685f56">${t("fallback")}<br /><a href="${link}" style="color:#c8001a;word-break:break-all">${link}</a></p>
</td></tr>
<tr><td style="padding:32px 32px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td height="1" bgcolor="#d5cdc0" style="height:1px;font-size:0;line-height:0;background:#d5cdc0">&nbsp;</td></tr></table></td></tr>
<tr><td align="center" lang="en" style="padding:22px 32px 38px">
<p style="margin:0;font:italic 21px/28px ${SERIF};color:#c8001a">Gauruh</p>
<p style="margin:6px 0 0;font:14px/20px ${SANS};color:#685f56">© ${YEAR} Gaurab Subedi</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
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
