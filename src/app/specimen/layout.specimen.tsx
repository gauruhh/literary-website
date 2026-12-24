import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { specimenFontVariables } from "./_specimen/fonts";
import "./_specimen/specimen.css";

/*
 * P7-1 design specimens. This route exists only in builds made with DESIGN_SPECIMENS=1: its
 * files use the `.specimen.tsx` page extension, which next.config.ts recognises only then, so a
 * normal (production) build has no /specimen route at all (checked in CI by
 * scripts/check-specimen-excluded.mjs). Fabricated content only; never indexed.
 */
export const metadata: Metadata = {
  title: "Design specimens (P7-1, development only)",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { colorScheme: "light dark" };

export default function SpecimenLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={specimenFontVariables}>
      <body className="sp-body">{children}</body>
    </html>
  );
}
