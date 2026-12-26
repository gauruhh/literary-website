"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { publicChange, question } from "@/components/admin/question";
import { adminStyles } from "@/components/admin/styles";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { mediaLimits } from "@/config/media";
import { useHydrated } from "@/lib/react/use-hydrated";
import { setWorkMedia } from "./actions";
import type { FigureImage } from "./queries";
import { claimedType, formatBytes, sizeLimitError } from "./schema";
import { uploadMedia, type UploadStep } from "./upload";

/*
 * The cover of one work, on its own page (P7-7 E): the present cover, a new picture seen before
 * it is uploaded, a picture already in the library, and removal. Everything goes through the
 * same checked upload and the same audited action as the media library; no file is ever deleted.
 */

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif,.jpg,.jpeg,.png,.webp,.avif";
/** Large enough for the widest copy that readers are served. */
const GOOD_WIDTH = 1200;

type Picked = { file: File; url: string; width: number; height: number };
type Message = { kind: "status" | "error"; text: string };

/** Reads the picture in this browser, so a wrong file is refused before any upload. */
async function readPicture(file: File): Promise<Picked | string> {
  const type = claimedType(file.name, file.type);
  if (!type || type === "application/pdf") {
    return "That is not a picture this site accepts. Choose a JPEG, PNG, WebP or AVIF file.";
  }
  const tooBig = sizeLimitError("image", file.size);
  if (tooBig) return tooBig;
  const url = URL.createObjectURL(file);
  const picture = new Image();
  picture.src = url;
  try {
    await picture.decode();
  } catch {
    URL.revokeObjectURL(url);
    return "The picture could not be opened. The file may be damaged.";
  }
  const { naturalWidth: width, naturalHeight: height } = picture;
  if (width * height > mediaLimits.image.maxPixels) {
    URL.revokeObjectURL(url);
    return `This picture has ${Math.round((width * height) / 1e6)} megapixels. The limit is ${mediaLimits.image.maxPixels / 1e6}.`;
  }
  return { file, url, width, height };
}

export function CoverPanel({
  workId,
  published,
  coverId,
  images,
}: {
  workId: string;
  /** Readers see a change at once: every change asks first. */
  published: boolean;
  coverId: string | null;
  /** The work's own images and the shared ones. */
  images: FigureImage[];
}) {
  const hydrated = useHydrated();
  const { confirm, confirmDialog } = useConfirm();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [step, setStep] = useState<UploadStep | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const cover = images.find((image) => image.id === coverId);
  const others = images.filter((image) => image.id !== coverId);

  // The preview's memory is given back when another picture is chosen or the page is left.
  useEffect(() => () => void (picked && URL.revokeObjectURL(picked.url)), [picked]);

  async function choose(file: File | undefined) {
    setMessage(null);
    setPicked(null);
    if (!file) return;
    const result = await readPicture(file);
    if (typeof result === "string") {
      if (input.current) input.current.value = "";
      return setMessage({ kind: "error", text: result });
    }
    setPicked(result);
  }

  function clearChoice() {
    setPicked(null);
    if (input.current) input.current.value = "";
  }

  /** Asks when readers would see it, or when a cover is replaced. */
  function agreed(verb: string) {
    if (published) return confirm(publicChange(verb));
    if (!cover) return Promise.resolve(true);
    return confirm(
      question("Replace the present cover? Its file stays in the media library.", verb),
    );
  }

  async function attach(mediaId: string): Promise<Message> {
    const form = new FormData();
    form.set("workId", workId);
    form.set("slot", "cover");
    form.set("mediaId", mediaId);
    const result = await setWorkMedia({}, form).catch(() => ({
      error: "The connection failed, so the cover was not changed. Try again.",
      done: undefined,
    }));
    return result.error
      ? { kind: "error", text: result.error }
      : { kind: "status", text: result.done ?? "" };
  }

  async function run(work: () => Promise<Message>) {
    setBusy(true);
    setMessage(null);
    setMessage(await work());
    setStep(null);
    setBusy(false);
  }

  async function uploadChosen() {
    if (!picked || busy || !(await agreed("Use this cover"))) return;
    await run(async () => {
      const sent = await uploadMedia(picked.file, workId, setStep);
      if (!sent.ok) return { kind: "error", text: sent.error };
      const result = await attach(sent.id);
      clearChoice();
      return result.kind === "status"
        ? result
        : {
            kind: "error",
            text: `The picture is in the media library, but it is not the cover yet: ${result.text}`,
          };
    });
  }

  async function setExisting(image: FigureImage) {
    if (busy || !(await agreed("Use this cover"))) return;
    await run(() => attach(image.id));
  }

  async function remove() {
    const request = published
      ? publicChange("Remove the cover")
      : question("Remove the cover? Its file stays in the media library.", "Remove the cover");
    if (busy || !(await confirm(request))) return;
    await run(() => attach(""));
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="studio-section" data-testid="cover-panel">
      {confirmDialog}
      <h2 id={`${id}-heading`}>Cover</h2>
      <div className="cover-panel">
        <figure className="cover-frame" data-empty={cover || picked ? undefined : ""}>
          {picked ? (
            // eslint-disable-next-line @next/next/no-img-element -- a local preview, not yet uploaded
            <img
              src={picked.url}
              width={picked.width}
              height={picked.height}
              alt="The new cover, not uploaded yet"
              data-testid="cover-preview"
            />
          ) : cover ? (
            <LibraryPicture image={cover} alt="The present cover" testId="cover-current" />
          ) : null}
          <figcaption>
            {picked
              ? `Preview: ${picked.width} × ${picked.height} px, ${formatBytes(picked.file.size)}`
              : cover
                ? `Present cover: ${cover.filename}${cover.shared ? " (shared)" : ""}`
                : "No cover. The title is shown on a plain card."}
          </figcaption>
        </figure>

        <div className="cover-controls">
          <div className="studio-field">
            <label htmlFor={`${id}-file`}>{cover ? "Replace with a new picture" : "Picture"}</label>
            <input
              ref={input}
              id={`${id}-file`}
              type="file"
              accept={ACCEPT}
              disabled={!hydrated || busy}
              aria-describedby={`${id}-hint`}
              onChange={(event) => void choose(event.target.files?.[0])}
            />
            <p id={`${id}-hint`} className="studio-note">
              JPEG, PNG, WebP or AVIF, up to {formatBytes(mediaLimits.image.maxBytes)}. Best at{" "}
              {GOOD_WIDTH} px wide or more. Any shape works: the whole picture is always shown,
              never cropped.
            </p>
          </div>
          {picked && picked.width < GOOD_WIDTH ? (
            <p className="studio-note" data-testid="cover-small">
              This picture is {picked.width} px wide. It can be used, but it may look soft on large
              screens.
            </p>
          ) : null}
          {picked ? (
            <div className="studio-actions">
              <button
                type="button"
                className={adminStyles.primary}
                disabled={busy}
                onClick={() => void uploadChosen()}
                data-testid="cover-upload"
              >
                {busy ? "Working…" : "Upload and use as cover"}
              </button>
              <button
                type="button"
                className={adminStyles.secondary}
                disabled={busy}
                onClick={clearChoice}
              >
                Choose another
              </button>
            </div>
          ) : cover ? (
            <div className="studio-actions">
              <button
                type="button"
                className={adminStyles.secondary}
                disabled={!hydrated || busy}
                onClick={() => void remove()}
                data-testid="cover-remove"
              >
                Remove the cover
              </button>
            </div>
          ) : null}
          {step ? (
            <progress
              max={100}
              value={step.phase === "checking" ? undefined : step.percent}
              aria-label="Upload progress"
            />
          ) : null}
          <p
            role={message?.kind === "error" ? "alert" : "status"}
            className={message?.kind === "error" ? "studio-error" : "studio-note"}
            data-testid="cover-message"
          >
            {message?.text ?? step?.message ?? ""}
          </p>
        </div>
      </div>

      {others.length > 0 ? (
        <details className="studio-more" data-testid="cover-library">
          <summary>Choose from the media library ({others.length})</summary>
          <ul className="picture-grid">
            {others.map((image) => (
              <li key={image.id}>
                <button
                  type="button"
                  disabled={!hydrated || busy}
                  aria-label={`Use as cover: ${image.filename}`}
                  onClick={() => void setExisting(image)}
                >
                  <LibraryPicture image={image} alt="" />
                  <span>
                    {image.filename}
                    {image.shared ? " (shared)" : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : (
        <p className="studio-note">
          Pictures you add in the{" "}
          <Link href="/admin/media" className="underline underline-offset-4">
            media library
          </Link>{" "}
          can be chosen here too.
        </p>
      )}
    </section>
  );
}

/** A picture from the library, by its smallest served copy. */
export function LibraryPicture({
  image,
  alt,
  testId,
}: {
  image: Pick<FigureImage, "copies">;
  alt: string;
  testId?: string;
}) {
  const copy = image.copies[0];
  if (!copy) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- private, authenticated media route
    <img
      src={`/media/${copy.id}`}
      width={copy.width}
      height={copy.height}
      alt={alt}
      loading="lazy"
      decoding="async"
      data-testid={testId}
    />
  );
}
