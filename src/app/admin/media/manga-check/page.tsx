import type { Metadata } from "next";
import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { Icon } from "@/components/ui/Icon";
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
      <div className="studio-page">
        <header>
          <Link href="/admin/media" className="studio-back">
            <Icon name="left" className="site-icon" />
            Media
          </Link>
          <div className="studio-head">
            <h1>Check an HTML or SVG manga file</h1>
          </div>
        </header>
        <MangaImporter mode="check" fontClass={mangaFontVariables} />
      </div>
    </>
  );
}
