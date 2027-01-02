import { Logo } from "@/components/layout/Logo";

/**
 * Rendered when the `[locale]` segment itself is invalid (e.g. `/xx/poetry` or `/unknown.txt`),
 * so no localised layout exists. Kept dependency-free and bilingual, in the site's colours and
 * the device's theme (there is no stored-theme script on this page).
 */
const CSS = `
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f7f4ec;color:#292620;font-family:Georgia,"Noto Serif Devanagari",serif}
main{padding:2rem 1rem;text-align:center}
img{width:6rem;height:6rem}
h1{margin:1.25rem 0;font-size:1.5rem;font-weight:400;line-height:1.4}
h1 span{display:block;color:#685f56;font-size:1.25rem}
a{display:inline-block;margin:.25rem;padding:.7rem 1.25rem;border:1px solid;border-radius:4px;color:inherit;font-family:system-ui,sans-serif;font-size:.9375rem;text-decoration:none}
a:focus-visible{outline:2px solid #c8001a;outline-offset:3px}
@media(prefers-color-scheme:dark){body{background:#161616;color:#efe9de}h1 span{color:#b3aa9c}a:focus-visible{outline-color:#ff5a66}}`;

export default function GlobalNotFound() {
  return (
    <html lang="ne">
      <head>
        <title>पृष्ठ फेला परेन | Gauruh</title>
        <meta name="color-scheme" content="light dark" />
        <style>{CSS}</style>
      </head>
      <body>
        <main>
          <Logo name="signature" lazy />
          <h1>
            पृष्ठ फेला परेन
            <span lang="en">Page not found</span>
          </h1>
          {/* Plain links: another document, with its own language and layout. */}
          {(
            [
              ["ne", "गृहपृष्ठ"],
              ["en", "Home"],
            ] as const
          ).map(([locale, home]) => (
            <a key={locale} href={`/${locale}`} lang={locale}>
              {home}
            </a>
          ))}
        </main>
      </body>
    </html>
  );
}
