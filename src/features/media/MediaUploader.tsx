"use client";

import { useId, useRef, useState } from "react";
import { adminStyles } from "@/components/admin/styles";
import { useHydrated } from "@/lib/react/use-hydrated";
import { finalizeMediaUpload, prepareMediaUpload } from "./actions";
import { ACCEPT_ATTRIBUTE, formatBytes } from "./schema";

/*
 * Upload panel (Phase 3 M5 checkpoint 2). Each file: the server prepares a private path, the
 * browser sends the file straight to the private bucket with the administrator's own session
 * (showing progress), then the server checks it completely and makes the derived files.
 * Files are handled one after another. Every outcome is announced in a live region.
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

const BUSY_RETRIES = 10;
const BUSY_DELAY_MS = 3_000;

function sendToStorage(
  upload: { url: string; apikey: string; token: string },
  file: File,
  contentType: string,
  onProgress: (percent: number) => void,
): Promise<{ ok: boolean; status: number }> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open("POST", upload.url);
    request.setRequestHeader("Authorization", `Bearer ${upload.token}`);
    request.setRequestHeader("apikey", upload.apikey);
    request.setRequestHeader("Content-Type", contentType);
    // Stored with the object; Storage returns it on every read (owner decision: no-cache).
    request.setRequestHeader("Cache-Control", "no-cache");
    request.setRequestHeader("x-upsert", "false");
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () =>
      resolve({ ok: request.status >= 200 && request.status < 300, status: request.status });
    request.onerror = () => resolve({ ok: false, status: 0 });
    request.onabort = () => resolve({ ok: false, status: 0 });
    request.send(file);
  });
}

function storageError(status: number): string {
  if (status === 0) return "The connection was lost during the upload. Try again.";
  if (status === 413) return "Storage refused the file because it is too large.";
  if (status === 401 || status === 403)
    return "Storage refused the upload. Sign in again and retry.";
  return `Storage refused the upload (status ${status}). Try again.`;
}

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
    const prepared = await prepareMediaUpload({
      filename: file.name,
      type: file.type,
      bytes: file.size,
      workId: work,
    });
    if (!prepared.ok) return update(key, { phase: "failed", message: prepared.error });

    update(key, { phase: "uploading", message: "Uploading…" });
    const sent = await sendToStorage(prepared.upload, file, prepared.contentType, (percent) =>
      update(key, { percent }),
    );
    if (!sent.ok) return update(key, { phase: "failed", message: storageError(sent.status) });

    update(key, {
      phase: "checking",
      percent: 100,
      message: "Checking the file and making copies…",
    });
    for (let attempt = 0; ; attempt += 1) {
      const result = await finalizeMediaUpload({
        id: prepared.id,
        ext: prepared.ext,
        filename: file.name,
        workId: work,
      });
      if (result.ok) return update(key, { phase: "done", message: result.summary });
      if (!result.busy || attempt >= BUSY_RETRIES) {
        return update(key, { phase: "failed", message: result.error });
      }
      update(key, { message: result.error });
      await new Promise((resolve) => setTimeout(resolve, BUSY_DELAY_MS));
    }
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
        try {
          await uploadOne(file, queued[i]!.key, work);
        } catch {
          update(queued[i]!.key, { phase: "failed", message: "The upload failed. Try again." });
        }
      }
    } finally {
      setRunning(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <section aria-labelledby={`${fileId}-heading`} className="space-y-4">
      <h2 id={`${fileId}-heading`} className="font-display text-2xl">
        Upload
      </h2>
      <form onSubmit={onSubmit} className="space-y-4" data-testid="media-upload-form">
        <div>
          <label htmlFor={workId} className="font-medium">
            Belongs to
          </label>
          <select
            id={workId}
            name="workId"
            defaultValue={defaultWork ?? ""}
            className={adminStyles.field}
            disabled={running}
          >
            <option value="">Shared image (no work)</option>
            {works.map((work) => (
              <option key={work.id} value={work.id}>
                {work.label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-sm text-ink-muted">A PDF must belong to a work.</p>
        </div>
        <div>
          <label htmlFor={fileId} className="font-medium">
            Files
          </label>
          <input
            ref={inputRef}
            id={fileId}
            type="file"
            multiple
            accept={ACCEPT_ATTRIBUTE}
            className={adminStyles.field}
            disabled={running}
            aria-describedby={`${fileId}-hint`}
          />
          <p id={`${fileId}-hint`} className="mt-1 text-sm text-ink-muted">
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
                {row.name} <span className="text-sm text-ink-muted">({formatBytes(row.size)})</span>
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
                className={
                  row.phase === "failed"
                    ? "text-sm font-medium text-danger"
                    : "text-sm text-ink-muted"
                }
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
