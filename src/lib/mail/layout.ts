/**
 * The look of every Gauruh email, in one place: the two account emails that Supabase sends
 * (scripts/email-templates.mjs writes them from here) and the site's own (./letters.ts).
 * Written for email programs: tables, inline styles, web-safe fonts, one small picture that is
 * decoration only. Every value is finished HTML: whoever calls this has escaped it.
 */

const SERIF = "Gelasio,Georgia,'Noto Serif Devanagari','Times New Roman',serif";
const SANS = "Arial,Helvetica,'Noto Sans Devanagari',sans-serif";

export const TAGLINE = {
  en: "<em>An independent literary space.</em>",
  ne: "एक स्वतन्त्र साहित्यिक स्थान।",
};
export const FALLBACK = {
  en: "If the button does not work, copy this address into your browser:",
  ne: "बटनले काम गरेन भने यो ठेगाना आफ्नो ब्राउजरमा राख्नुहोस्:",
};

export type Layout = {
  lang: string;
  title: string;
  preview: string;
  tagline: string;
  /** The site's address, for the picture. */
  site: string;
  body: string;
  link?: { href: string; button: string; fallback: string };
  note?: string;
  /** Finished paragraphs after the button. */
  after?: string;
  year: number;
};

/** A paragraph of the body, or a small one below the button. */
export const paragraph = (html: string) =>
  `<p style="margin:13px 0 0;max-width:356px;font:17px/25px ${SANS};color:#292620">${html}</p>`;
export const small = (html: string) =>
  `<p style="margin:16px 0 0;font:13px/19px ${SANS};color:#685f56">${html}</p>`;
/** Somebody's own words: line breaks kept, a rule at the side. */
export const quote = (html: string) =>
  `<p style="margin:13px 0 0;padding:0 0 0 14px;border-left:2px solid #d5cdc0;font:17px/25px ${SANS};color:#292620;white-space:pre-line">${html}</p>`;
export const anchor = (href: string, html: string) =>
  `<a href="${href}" style="color:#c8001a">${html}</a>`;

const button = ({ link }: Layout) =>
  link
    ? `<tr><td style="padding:26px 32px 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#292620" style="background:#292620;border-radius:5px">
<a href="${link.href}" style="display:block;padding:14px 16px;font:bold 17px/24px ${SANS};color:#f7f4ec;text-decoration:none">${link.button}</a>
</td></tr></table>
</td></tr>
`
    : "";

const closing = ({ note, link, after = "" }: Layout) =>
  note || link || after
    ? `<tr><td align="left" style="padding:26px 32px 0">
${
  note
    ? `<p style="margin:0;max-width:304px;font:15px/22px ${SANS};color:#685f56">${note}</p>
`
    : ""
}${
        link
          ? `<p style="margin:16px 0 0;font:13px/19px ${SANS};color:#685f56">${link.fallback}<br /><a href="${link.href}" style="color:#c8001a;word-break:break-all">${link.href}</a></p>
`
          : ""
      }${after ? `${after}\n` : ""}</td></tr>
`
    : "";

export function layout(p: Layout): string {
  return `<!doctype html>
<html lang="${p.lang}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light only" />
<meta name="supported-color-schemes" content="light only" />
<title>${p.title}</title>
</head>
<body style="margin:0;padding:0;background:#f7f4ec;color:#292620">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${p.preview}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f7f4ec" style="background:#f7f4ec">
<tr><td align="center">
<table role="presentation" width="420" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:420px">
<tr><td align="center" style="padding:31px 32px 0">
<img src="${p.site}/brand/gauruh-smiley.png" width="48" height="48" alt="" style="display:block;border:0" />
<p lang="en" style="margin:9px 0 0;font:italic 33px/40px ${SERIF};color:#292620">Gauruh</p>
<p style="margin:3px 0 0;font:15px/22px ${SERIF};color:#685f56">${p.tagline}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:21px"><tr><td width="40" height="2" bgcolor="#ff0018" style="width:40px;height:2px;font-size:0;line-height:0;background:#ff0018">&nbsp;</td></tr></table>
</td></tr>
<tr><td align="left" style="padding:34px 32px 0">
<h1 style="margin:0;font:400 29px/36px ${SERIF};color:#292620">${p.title}</h1>
${p.body}
</td></tr>
${button(p)}${closing(p)}<tr><td style="padding:32px 32px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td height="1" bgcolor="#d5cdc0" style="height:1px;font-size:0;line-height:0;background:#d5cdc0">&nbsp;</td></tr></table></td></tr>
<tr><td align="center" lang="en" style="padding:22px 32px 38px">
<p style="margin:0;font:italic 21px/28px ${SERIF};color:#c8001a">Gauruh</p>
<p style="margin:6px 0 0;font:14px/20px ${SANS};color:#685f56">© ${p.year} Gaurab Subedi</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}
