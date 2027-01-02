"use client";

import { useEffect, useId, useRef, useState } from "react";
import { shrinkPicture } from "@/lib/media/shrink";
import { useHydrated } from "@/lib/react/use-hydrated";

/** The server's own limits (config/media.ts, which this file must not pull into the browser). */
const MAX_FILES = 3;
const MAX_BYTES = 5 * 1024 * 1024;
const SIDE = 2400;

export type PictureLabels = {
  add: string;
  hint: string;
  remove: string;
  picture: string;
  refused: string;
  tooMany: string;
};
type Chosen = { file: File; url: string; id: number };

/**
 * Up to three pictures for one message. They stay chosen in this page until the message has
 * arrived, whatever happens in between; `append` puts them into what is sent. Without script the
 * browser's own file field sends them.
 */
export function usePictures(room = MAX_FILES) {
  const [chosen, setChosen] = useState<Chosen[]>([]);
  const next = useRef(0);
  const [note, setNote] = useState<"refused" | "tooMany" | null>(null);
  const [busy, setBusy] = useState(false);
  // "Send" pressed while a picture is still being prepared: it goes as soon as that is done.
  const [held, setHeld] = useState(false);
  const waiting = useRef<HTMLFormElement | null>(null);
  useEffect(() => {
    if (busy) return;
    waiting.current?.requestSubmit();
    waiting.current = null;
  }, [busy]);
  const free = Math.min(room, MAX_FILES) - chosen.length;
  return {
    chosen,
    note,
    busy,
    free,
    held,
    /** Whether sending has to wait for a picture; it then starts by itself. */
    hold(form: HTMLFormElement) {
      if (busy) {
        waiting.current = form;
        setHeld(true);
      }
      return busy;
    },
    async choose(files: File[]) {
      setNote(files.length > free ? "tooMany" : null);
      setBusy(true);
      const ready: Chosen[] = [];
      for (const file of files.slice(0, free)) {
        try {
          if (file.size > MAX_BYTES || !/^image\/(?:jpeg|png|webp)$/.test(file.type)) throw 0;
          const small = await shrinkPicture(file, SIDE, "picture");
          // A plain drawing can grow: then the original goes, and the server draws it anew.
          const best = small.size < file.size ? small : file;
          ready.push({ file: best, url: URL.createObjectURL(best), id: next.current++ });
        } catch {
          setNote("refused");
          // Not without the picture the reader wanted to send: they see why, and decide.
          waiting.current = null;
        }
      }
      setChosen((now) => [...now, ...ready]);
      setHeld(false);
      setBusy(false);
    },
    remove(id: number) {
      setNote(null);
      setChosen((now) =>
        now.filter((one) => {
          if (one.id === id) URL.revokeObjectURL(one.url);
          return one.id !== id;
        }),
      );
    },
    clear() {
      for (const { url } of chosen) URL.revokeObjectURL(url);
      setChosen([]);
      setNote(null);
    },
    append(data: FormData) {
      data.delete("pictures");
      for (const { file } of chosen) data.append("pictures", file);
    },
  };
}

export function Pictures({
  pictures,
  labels,
  invalid,
}: {
  pictures: ReturnType<typeof usePictures>;
  labels: PictureLabels;
  invalid?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const hydrated = useHydrated();
  const { chosen, note, busy, free } = pictures;
  return (
    <div className="pictures" data-testid="pictures">
      {chosen.length > 0 ? (
        <ul>
          {chosen.map((picture, index) => (
            <li key={picture.id}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a picture still on this device */}
              <img src={picture.url} alt={`${labels.picture} ${index + 1}`} />
              <button
                type="button"
                className="plain-button"
                aria-label={`${labels.remove}: ${labels.picture} ${index + 1}`}
                onClick={() => {
                  pictures.remove(picture.id);
                  input.current?.focus();
                }}
              >
                {labels.remove}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <label className="plain-button file-button" data-off={free < 1 || busy ? "" : undefined}>
        {labels.add}
        <input
          ref={input}
          type="file"
          name="pictures"
          multiple
          accept="image/jpeg,image/png,image/webp"
          disabled={hydrated && (free < 1 || busy)}
          aria-describedby={`${id}-hint ${id}-note`}
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            const files = [...(event.currentTarget.files ?? [])];
            // The same file can be chosen again after it was taken out.
            event.currentTarget.value = "";
            void pictures.choose(files);
          }}
        />
      </label>
      <p id={`${id}-hint`} className="field-hint">
        {labels.hint}
      </p>
      <p id={`${id}-note`} role="status" className="field-note">
        {note ? labels[note] : ""}
      </p>
    </div>
  );
}
