"use client";

import { useState } from "react";
import { adminStyles } from "@/components/admin/styles";
import { useHydrated } from "@/lib/react/use-hydrated";
import { createZip, type ZipEntry } from "@/lib/zip";
import type { ExportMedia } from "./export";

/*
 * "Export with media files" (Phase 3 M5, plan step 8). The server lists the work's text and
 * page documents and its media files with their SHA-256; this browser fetches each file through
 * the admin-only routes (originals: /admin/media/<id>/original; manga page files: /media/<id>),
 * checks every byte against the recorded SHA-256, and only then writes the archive. A file that
 * is missing or differs stops the export: no partial archive is offered.
 */

type Plan = {
  filename: string;
  exportedAt: string;
  entries: { name: string; data: string }[];
  media: ExportMedia[];
};

async function sha256(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function ExportWithMedia({ workId }: { workId: string }) {
  const hydrated = useHydrated();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "status" | "error"; text: string } | null>(null);

  async function run() {
    setBusy(true);
    setMessage({ kind: "status", text: "Preparing the export…" });
    try {
      const response = await fetch(`/admin/works/${workId}/export?format=entries`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok)
        throw new Error("The export could not be prepared. Sign in again if needed.");
      const plan = (await response.json()) as Plan;
      const entries: ZipEntry[] = plan.entries.map((entry) => ({ ...entry }));
      for (const [index, file] of plan.media.entries()) {
        setMessage({
          kind: "status",
          text: `Fetching and checking file ${index + 1} of ${plan.media.length}…`,
        });
        const url =
          file.role === "original" ? `/admin/media/${file.id}/original` : `/media/${file.id}`;
        const download = await fetch(url, { credentials: "same-origin", cache: "no-store" });
        if (!download.ok) throw new Error(`A file could not be fetched (${file.path}).`);
        const bytes = await download.arrayBuffer();
        if (bytes.byteLength !== file.bytes || (await sha256(bytes)) !== file.sha256) {
          throw new Error(`A file does not match its recorded SHA-256 (${file.path}).`);
        }
        entries.push({ name: file.path, data: new Uint8Array(bytes) });
      }
      const zip = createZip(entries, new Date(plan.exportedAt));
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([zip as Uint8Array<ArrayBuffer>], { type: "application/zip" }),
      );
      link.download = plan.filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      setMessage({
        kind: "status",
        text: `Export ready: ${plan.media.length} media file${plan.media.length === 1 ? "" : "s"}, each checked against its SHA-256.`,
      });
    } catch (error) {
      setMessage({
        kind: "error",
        text: `${error instanceof Error ? error.message : "The export failed."} No archive was made.`,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1" data-testid="export-with-media">
      <button
        type="button"
        className={adminStyles.secondary}
        disabled={!hydrated || busy}
        onClick={() => void run()}
      >
        {busy ? "Exporting…" : "Export with media files (ZIP)"}
      </button>
      <p
        role={message?.kind === "error" ? "alert" : "status"}
        className={
          message?.kind === "error" ? "text-sm font-medium text-danger" : "text-sm text-ink-muted"
        }
      >
        {message?.text ?? ""}
      </p>
    </div>
  );
}
