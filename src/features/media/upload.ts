import { finalizeMediaUpload, prepareMediaUpload } from "./actions";

/*
 * One upload from the browser (Phase 3 M5 checkpoint 2): the server prepares a private path, the
 * browser sends the file straight to the private bucket with the administrator's own session
 * (showing progress), then the server checks it completely and makes the derived files.
 */

export type UploadStep =
  | { phase: "uploading"; percent: number; message: string }
  | { phase: "checking"; percent: number; message: string };

export type UploadOutcome =
  { ok: true; id: string; summary: string } | { ok: false; error: string };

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

/** Uploads one file for a work (null: a shared image). Never throws. */
export async function uploadMedia(
  file: File,
  workId: string | null,
  onStep: (step: UploadStep) => void,
): Promise<UploadOutcome> {
  try {
    const prepared = await prepareMediaUpload({
      filename: file.name,
      type: file.type,
      bytes: file.size,
      workId,
    });
    if (!prepared.ok) return prepared;
    onStep({ phase: "uploading", percent: 0, message: "Uploading…" });
    const sent = await sendToStorage(prepared.upload, file, prepared.contentType, (percent) =>
      onStep({ phase: "uploading", percent, message: "Uploading…" }),
    );
    if (!sent.ok) return { ok: false, error: storageError(sent.status) };

    let message = "Checking the file and making copies…";
    for (let attempt = 0; ; attempt += 1) {
      onStep({ phase: "checking", percent: 100, message });
      const result = await finalizeMediaUpload({
        id: prepared.id,
        ext: prepared.ext,
        filename: file.name,
        workId,
      });
      if (result.ok) return { ok: true, id: prepared.id, summary: result.summary };
      if (!result.busy || attempt >= BUSY_RETRIES) return { ok: false, error: result.error };
      message = result.error;
      await new Promise((resolve) => setTimeout(resolve, BUSY_DELAY_MS));
    }
  } catch {
    return { ok: false, error: "The upload failed. Try again." };
  }
}
