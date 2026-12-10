import type { Metadata } from "next";
import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { MangaImporter } from "@/features/manga/MangaImporter";
import { requireAdminPage } from "@/lib/auth/session";
import { mangaFontVariables } from "@/styles/manga-fonts";

export const metadata: Metadata = { title: "Check a manga file" };

/**
 * The browser-only dry run (owner decision D5): parse, convert and report an HTML or SVG manga
 * file without uploading, storing or sending anything. Only the technical report, which holds
 * no text of the work, is meant to be shared.
 */
export default async function MangaCheckPage() {
  const viewer = await requireAdminPage();
  return (
    <>
      <AdminNav current="/admin/media" userId={viewer.userId} />
      <div className="space-y-4">
        <p className="text-sm text-ink-muted">
          <Link href="/admin/media" className="underline underline-offset-4">
            Media
          </Link>{" "}
          / check a manga file
        </p>
        <h1 className="font-display text-3xl">Check an HTML or SVG manga file</h1>
        <MangaImporter mode="check" fontClass={mangaFontVariables} />
      </div>
    </>
  );
}
