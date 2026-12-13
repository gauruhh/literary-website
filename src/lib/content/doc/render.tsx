import type { ReactNode } from "react";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { isSafeHref, type LiteraryBlock, type LiteraryDoc, type LiteraryInline } from "./model";

/*
 * The allow-listed renderer (ADR-004, ADR-025, CLAUDE.md rule 5). It turns a document that has
 * passed parseLiteraryDoc into React elements: one element type per node in the model, text
 * as React text (escaped), never raw HTML. The same component renders the admin preview and
 * the public page, so the preview shows exactly what readers will see.
 *
 * Text is never changed: verse keeps every space, tab and line break (the `.verse` styles set
 * `white-space: pre-wrap`, no hyphenation or justification), and a node outside the model is
 * not rendered at all.
 */

type VerseMarks = { type: "bold" } | { type: "italic" };
type Marks = NonNullable<Extract<LiteraryInline, { type: "text" }>["marks"]> | VerseMarks[];

export type LiteraryTextLabels = {
  /** Heading of the notes list (screen readers and sighted readers). */
  notes: string;
  /** Accessible name of the link from a note back to its place in the text. */
  backToText: (number: string) => string;
  /** Accessible name of a note reference in the text. */
  noteReference: (number: string) => string;
};

/**
 * FR-07: the served copies of each figure's image, by the original's id (widths ascending).
 * Built on the server from media rows the visitor may read (RLS: only while the work is
 * readable), so a figure whose image is not available renders its caption only.
 */
export type FigureSources = Record<string, { id: string; width: number; height: number }[]>;

type Context = {
  lang: string;
  idPrefix: string;
  labels: LiteraryTextLabels;
  notes: string[];
  sidenotes: boolean;
  figures: FigureSources;
};

function withMarks(text: string, marks: Marks | undefined, key: number): ReactNode {
  let node: ReactNode = text;
  // Inner to outer in a fixed order, so the same marks always nest the same way.
  for (const type of ["italic", "bold", "link"] as const) {
    const mark = marks?.find((item) => item.type === type);
    if (!mark) continue;
    if (mark.type === "italic") node = <em>{node}</em>;
    else if (mark.type === "bold") node = <strong>{node}</strong>;
    else if (mark.type === "link" && "attrs" in mark && isSafeHref(mark.attrs.href)) {
      const external = !mark.attrs.href.startsWith("/");
      node = (
        <a href={mark.attrs.href} rel={external ? "noopener noreferrer" : undefined}>
          {node}
        </a>
      );
    }
  }
  return <span key={key}>{node}</span>;
}

function renderInline(content: LiteraryInline[] | undefined, ctx: Context): ReactNode[] {
  return (content ?? []).map((node, index) => {
    switch (node.type) {
      case "text":
        return withMarks(node.text, node.marks, index);
      case "hardBreak":
        return <br key={index} />;
      case "footnote": {
        ctx.notes.push(node.attrs.note);
        const number = ctx.notes.length;
        const shown = toLocaleDigits(number, ctx.lang);
        const note = node.attrs.note;
        const ref = (
          <sup key={index} className="doc-footnote-ref">
            <a
              id={`${ctx.idPrefix}fnref-${number}`}
              href={`#${ctx.idPrefix}fn-${number}`}
              aria-label={ctx.labels.noteReference(shown)}
            >
              {shown}
            </a>
          </sup>
        );
        if (!ctx.sidenotes) return ref;
        // Essays (Phase 4 R3): the note also sits in the margin on wide screens. It is a visual
        // copy only; the numbered notes list stays the accessible source, so this is hidden
        // from assistive technology.
        return (
          <span key={index}>
            {ref}
            <span className="doc-sidenote" aria-hidden="true">
              <span className="doc-note-number">{shown}.</span> {note}
            </span>
          </span>
        );
      }
    }
  });
}

function renderBlock(node: LiteraryBlock, index: number, ctx: Context): ReactNode {
  switch (node.type) {
    case "paragraph":
      return node.content && node.content.length > 0 ? (
        <p key={index}>{renderInline(node.content, ctx)}</p>
      ) : (
        // An empty paragraph is an authored blank line.
        <p key={index} className="doc-blank" aria-hidden="true" />
      );
    case "heading":
      return node.attrs.level === 2 ? (
        <h2 key={index}>{renderInline(node.content, ctx)}</h2>
      ) : (
        <h3 key={index}>{renderInline(node.content, ctx)}</h3>
      );
    case "verse":
      return (
        <div key={index} className="verse doc-verse">
          {(node.content ?? []).map((text, i) => withMarks(text.text, text.marks, i))}
        </div>
      );
    case "epigraph":
      return (
        <blockquote key={index} className="doc-epigraph">
          {node.content.map((child, i) => renderBlock(child, i, ctx))}
        </blockquote>
      );
    case "dedication":
      return (
        <div key={index} className="doc-dedication">
          {node.content.map((child, i) => renderBlock(child, i, ctx))}
        </div>
      );
    case "pullQuote":
      return (
        <blockquote key={index} className="doc-pull-quote">
          <p>{renderInline(node.content, ctx)}</p>
        </blockquote>
      );
    case "sectionBreak":
      return <hr key={index} className="doc-section-break" />;
    case "figure": {
      const copies = ctx.figures[node.attrs.mediaId] ?? [];
      const largest = copies[copies.length - 1];
      const src = copies.find((copy) => copy.width >= 960) ?? largest;
      return (
        <figure key={index} className="doc-figure">
          {src && largest ? (
            // A plain img: the media route already serves sized WebP copies (no next/image).
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/media/${src.id}`}
              srcSet={copies.map((copy) => `/media/${copy.id} ${copy.width}w`).join(", ")}
              sizes="(min-width: 48rem) 48rem, 100vw"
              width={largest.width}
              height={largest.height}
              alt={node.attrs.decorative ? "" : node.attrs.alt}
              loading={index === 0 ? "eager" : "lazy"}
              decoding="async"
            />
          ) : null}
          {node.content && node.content.length > 0 ? (
            <figcaption>{renderInline(node.content, ctx)}</figcaption>
          ) : null}
        </figure>
      );
    }
  }
}

/**
 * Renders a validated literary document. `lang` is the work's language (set on the container
 * and used for note numbers); `idPrefix` keeps note anchors unique when several documents
 * share a page.
 */
export function LiteraryText({
  doc,
  lang,
  labels,
  idPrefix = "",
  sidenotes = false,
  figures = {},
}: {
  doc: LiteraryDoc;
  lang: string | undefined;
  labels: LiteraryTextLabels;
  idPrefix?: string;
  /** Also show each note in the margin on wide screens (essays). */
  sidenotes?: boolean;
  /** FR-07: served copies of the figures' images (see FigureSources). */
  figures?: FigureSources;
}) {
  const ctx: Context = { lang: lang ?? "en", idPrefix, labels, notes: [], sidenotes, figures };
  const body = (doc.content ?? []).map((node, index) => renderBlock(node, index, ctx));
  const notesHeadingId = `${idPrefix}notes-heading`;
  return (
    <div lang={lang} className="literary-text" data-testid="literary-text">
      {body}
      {ctx.notes.length > 0 ? (
        <section aria-labelledby={notesHeadingId} className="doc-notes">
          <h2 id={notesHeadingId}>{labels.notes}</h2>
          <ol>
            {ctx.notes.map((note, i) => {
              const shown = toLocaleDigits(i + 1, ctx.lang);
              return (
                <li key={i} id={`${idPrefix}fn-${i + 1}`}>
                  {/* Numbers in the work's own digits (list markers would always be Latin). */}
                  <span className="doc-note-number">{shown}.</span>{" "}
                  <span className="doc-note-text">{note}</span>{" "}
                  <a
                    href={`#${idPrefix}fnref-${i + 1}`}
                    aria-label={labels.backToText(shown)}
                    // System font: in Lora the arrow fetched its "math" subset (Phase 4 R6).
                    className="doc-note-back font-sans"
                  >
                    ↩
                  </a>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
