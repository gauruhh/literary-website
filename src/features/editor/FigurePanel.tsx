"use client";

import type { Editor } from "@tiptap/react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import type { FigureImage } from "@/features/media/queries";
import type { WorkLang } from "@/features/works/schema";
import { LIMITS } from "@/lib/content/doc/model";
import { buttonClass as button, primaryClass as primary } from "./EditorPanels";

const field =
  "block w-full rounded border border-parchment bg-paper px-3 py-2 text-ink " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sepia-text";

/** The copy to show for an image: the first at least 480 px wide, else the largest. */
function pickCopy(image: FigureImage | undefined) {
  if (!image || image.copies.length === 0) return null;
  return image.copies.find((copy) => copy.width >= 480) ?? image.copies[image.copies.length - 1]!;
}

/** What the editor shows for a figure: a served copy of its image, if it is in the list. */
export function figurePreviewIn(images: FigureImage[], mediaId: string) {
  const copy = pickCopy(images.find((image) => image.id === mediaId));
  return copy ? { src: `/media/${copy.id}`, width: copy.width, height: copy.height } : null;
}

/**
 * The image list the editor's figure view reads. The editor is created once, so the view asks
 * this holder, which the editor updates when the page sends a new list (after "refresh").
 */
export class FigureImageList {
  private images: FigureImage[];
  constructor(images: FigureImage[]) {
    this.images = images;
  }
  update(images: FigureImage[]) {
    this.images = images;
  }
  preview = (mediaId: string) => figurePreviewIn(this.images, mediaId);
}

/** The media library's alt text in the work's language, as a starting point (FR-07). */
function libraryAlt(image: FigureImage, lang: WorkLang): string {
  if (lang === "en") return image.altEn;
  if (lang === "ne") return image.altNe;
  return image.altNe || image.altEn;
}

/**
 * FR-07: inserts a figure, or edits the selected one: which image (this work's own or a shared
 * one), its alternative text, or "decorative" (owner decision F1: then the alt text is empty).
 * The caption is written in the editor, under the image.
 */
export function FigurePanel({
  editor,
  images,
  lang,
  textLang,
  onClose,
}: {
  editor: Editor;
  images: FigureImage[];
  lang: WorkLang;
  textLang: string | undefined;
  onClose: () => void;
}) {
  const router = useRouter();
  const editing = editor.isActive("figure");
  const current = editing ? editor.getAttributes("figure") : null;
  const [mediaId, setMediaId] = useState<string>(current ? String(current.mediaId ?? "") : "");
  const [alt, setAlt] = useState<string>(current ? String(current.alt ?? "") : "");
  const [decorative, setDecorative] = useState<boolean>(current?.decorative === true);
  const [error, setError] = useState<string | null>(null);
  const keptAlt = useRef("");
  const altId = useId();
  const decorativeId = useId();
  const legendId = useId();

  function choose(image: FigureImage) {
    setMediaId(image.id);
    if (!decorative && alt.trim() === "") setAlt(libraryAlt(image, lang));
  }

  function toggleDecorative(value: boolean) {
    setDecorative(value);
    if (value) {
      keptAlt.current = alt;
      setAlt("");
    } else if (alt === "") {
      setAlt(keptAlt.current);
    }
  }

  return (
    <form
      className="space-y-3 rounded border border-parchment p-3"
      data-testid="figure-panel"
      onSubmit={(event) => {
        event.preventDefault();
        if (!images.some((image) => image.id === mediaId)) {
          setError("Choose an image.");
          return;
        }
        if (!decorative && alt.trim() === "") {
          setError(
            "Describe the image for readers who cannot see it, or mark it as decorative if it adds nothing to the text.",
          );
          return;
        }
        const attrs = { mediaId, alt: decorative ? "" : alt, decorative };
        if (editing) editor.chain().focus().updateAttributes("figure", attrs).run();
        else editor.chain().focus().insertContent({ type: "figure", attrs }).run();
        onClose();
      }}
    >
      <fieldset aria-describedby={legendId} className="space-y-2">
        <legend className="text-sm font-medium">{editing ? "Change the image" : "Image"}</legend>
        <p id={legendId} className="text-sm text-ink-muted">
          Images of this work, and shared images.{" "}
          <a
            href="/admin/media"
            target="_blank"
            rel="noopener"
            className="underline underline-offset-4"
          >
            Upload on the Media page (new tab)
          </a>
          , then{" "}
          <button
            type="button"
            className="underline underline-offset-4"
            onClick={() => router.refresh()}
          >
            refresh this list
          </button>
          .
        </p>
        {images.length === 0 ? (
          <p className="text-sm">This work has no images yet.</p>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2">
            {images.map((image) => {
              const copy = pickCopy(image);
              return (
                <li key={image.id}>
                  <label className="block cursor-pointer space-y-1 rounded border border-parchment p-2 text-xs has-checked:border-ink has-checked:outline-2 has-checked:outline-ink">
                    <input
                      type="radio"
                      name="figure-image"
                      value={image.id}
                      checked={mediaId === image.id}
                      disabled={!copy}
                      onChange={() => choose(image)}
                      className="mr-1"
                    />
                    <span className="break-all">{image.filename || "Untitled image"}</span>
                    {image.shared ? <span className="text-ink-muted"> (shared)</span> : null}
                    {copy ? (
                      // eslint-disable-next-line @next/next/no-img-element -- derived copy via the media route
                      <img
                        src={`/media/${copy.id}`}
                        alt=""
                        width={copy.width}
                        height={copy.height}
                        loading="lazy"
                        className="block h-auto w-full"
                      />
                    ) : (
                      <span className="block text-ink-muted">Copies not ready yet</span>
                    )}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>

      <div className="flex items-center gap-2 text-sm">
        <input
          id={decorativeId}
          type="checkbox"
          checked={decorative}
          onChange={(event) => toggleDecorative(event.target.checked)}
          className="size-5"
        />
        <label htmlFor={decorativeId}>
          Decorative: it adds nothing to the text (screen readers skip it; no alternative text)
        </label>
      </div>

      <label htmlFor={altId} className="block text-sm">
        Alternative text (what the image shows, for readers who cannot see it)
        <textarea
          id={altId}
          className={`${field} mt-1 min-h-20`}
          value={alt}
          maxLength={LIMITS.altChars}
          lang={textLang}
          disabled={decorative}
          onChange={(event) => setAlt(event.target.value.replace(/[\r\n]+/g, " "))}
        />
      </label>

      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primary}>
          {editing ? "Update image" : "Insert image"}
        </button>
        {editing ? (
          <button
            type="button"
            className={button}
            onClick={() => {
              editor.chain().focus().deleteNode("figure").run();
              onClose();
            }}
          >
            Remove image
          </button>
        ) : null}
        <button
          type="button"
          className={button}
          onClick={() => {
            editor.commands.focus();
            onClose();
          }}
        >
          Cancel
        </button>
      </div>
      <p role="alert" className="text-sm text-danger">
        {error}
      </p>
    </form>
  );
}
