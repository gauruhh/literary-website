"use client";

import { useId, useRef, useState } from "react";
import { adminStyles } from "@/components/admin/styles";
import { useHydrated } from "@/lib/react/use-hydrated";
import { ACCEPT_ATTRIBUTE, formatBytes } from "./schema";
import { uploadMedia } from "./upload";

/*
 * Upload panel (Phase 3 M5 checkpoint 2): several files, one after another (upload.ts). Every
 * outcome is announced in a live region.
 */

type WorkOption = { id: string; label: string };

type Row = {
  key: string;
  name: string;
  size: number;
  phase: "waiting" | "uploading" | "checking" | "done" | "failed";
  percent: number;
  message: string;
};

export function MediaUploader({
  works,
  defaultWork,
}: {
  works: WorkOption[];
  /** The work preselected in "Belongs to" (on a chapter's page: its own work). */
  defaultWork?: string;
}) {
  const hydrated = useHydrated();
  const fileId = useId();
  const workId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);

  const update = (key: string, patch: Partial<Row>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  async function uploadOne(file: File, key: string, work: string | null) {
    const result = await uploadMedia(file, work, (step) => update(key, step));
    update(
      key,
      result.ok
        ? { phase: "done", message: result.summary }
        : { phase: "failed", message: result.error },
    );
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const files = [...(inputRef.current?.files ?? [])];
    if (files.length === 0) return;
    const form = new FormData(event.currentTarget);
    const work =
      typeof form.get("workId") === "string" && form.get("workId") !== ""
        ? String(form.get("workId"))
        : null;
    const queued = files.map((file, i) => ({
      key: `${Date.now()}-${i}`,
      name: file.name,
      size: file.size,
      phase: "waiting" as const,
      percent: 0,
      message: "Waiting…",
    }));
    setRows((current) => [...queued, ...current]);
    setRunning(true);
    try {
      for (const [i, file] of files.entries()) {
        await uploadOne(file, queued[i]!.key, work);
      }
    } finally {
      setRunning(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <section aria-labelledby={`${fileId}-heading`} className="studio-section">
      <h2 id={`${fileId}-heading`}>Upload</h2>
      <form onSubmit={onSubmit} className="media-upload" data-testid="media-upload-form">
        <div className="studio-field">
          <label htmlFor={workId}>Belongs to</label>
          <select id={workId} name="workId" defaultValue={defaultWork ?? ""} disabled={running}>
            <option value="">Shared image (no work)</option>
            {works.map((work) => (
              <option key={work.id} value={work.id}>
                {work.label}
              </option>
            ))}
          </select>
          <p className="studio-note">A PDF must belong to a work.</p>
        </div>
        <div className="studio-field">
          <label htmlFor={fileId}>Files</label>
          <input
            ref={inputRef}
            id={fileId}
            type="file"
            multiple
            accept={ACCEPT_ATTRIBUTE}
            disabled={running}
            aria-describedby={`${fileId}-hint`}
          />
          <p id={`${fileId}-hint`} className="studio-note">
            JPEG, PNG, WebP or AVIF images up to 15 MB and 30 megapixels; PDFs up to 25 MB and 500
            pages. Originals are kept unchanged and are never shown to visitors.
          </p>
        </div>
        <button type="submit" className={adminStyles.primary} disabled={!hydrated || running}>
          {running ? "Uploading…" : "Upload"}
        </button>
      </form>

      {rows.length > 0 && (
        <ul className="divide-y divide-parchment" aria-label="Uploads" data-testid="upload-list">
          {rows.map((row) => (
            <li key={row.key} className="space-y-1 py-3" data-phase={row.phase}>
              <p className="font-medium">
                {row.name} <span className="studio-note">({formatBytes(row.size)})</span>
              </p>
              {(row.phase === "uploading" || row.phase === "checking") && (
                <progress
                  className="w-full"
                  max={100}
                  value={row.phase === "checking" ? undefined : row.percent}
                  aria-label={`Upload progress of ${row.name}`}
                />
              )}
              <p
                role={row.phase === "failed" ? "alert" : "status"}
                className={row.phase === "failed" ? "studio-error" : "studio-note"}
              >
                {row.phase === "uploading" ? `Uploading… ${row.percent}%` : row.message}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
