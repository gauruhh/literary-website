import Link from "next/link";

/**
 * Rendered when the `[locale]` segment itself is invalid (e.g. `/xx/poetry` or `/unknown.txt`),
 * so no localised layout exists. Kept dependency-free and bilingual.
 */
export default function GlobalNotFound() {
  return (
    <html lang="ne">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#f5f0e6",
          color: "#302c28",
          fontFamily: "Georgia, 'Noto Serif Devanagari', serif",
        }}
      >
        <main style={{ textAlign: "center", padding: "2rem" }}>
          <h1 style={{ fontWeight: 400 }}>
            यो पृष्ठ सूचीमा छैन · <span lang="en">Not in the catalogue</span>
          </h1>
          <p>
            <Link href="/ne" style={{ color: "#76603f" }}>
              गृहपृष्ठ
            </Link>{" "}
            ·{" "}
            <Link href="/en" lang="en" style={{ color: "#76603f" }}>
              Home
            </Link>
          </p>
        </main>
      </body>
    </html>
  );
}
