import type { NodeViewRendererProps } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import type { ViewMutationRecord } from "@tiptap/pm/view";
import { figureReady } from "@/lib/content/doc/model";

/** What the editor shows for a figure's image: a served copy the administrator may load. */
export type FigurePreview = (
  mediaId: string,
) => { src: string; width: number; height: number } | null;

/**
 * FR-07: the editor's view of a figure. The image and a one-line note about its alternative
 * text are not editable; the caption below them is the node's own editable content. The image
 * is a derived copy loaded through the media route (never the original), and its alt text is
 * set as a DOM property, never as HTML.
 */
export function figureNodeView(preview: FigurePreview) {
  return ({ node }: NodeViewRendererProps) => {
    const dom = document.createElement("figure");
    dom.className = "editor-figure";
    dom.dataset.type = "figure";

    const frame = document.createElement("div");
    frame.contentEditable = "false";
    frame.className = "editor-figure-image";
    const img = document.createElement("img");
    img.decoding = "async";
    const note = document.createElement("p");
    note.className = "editor-figure-note";
    frame.append(img, note);

    const caption = document.createElement("figcaption");
    caption.dataset.placeholder = "Caption (optional)";
    dom.append(frame, caption);

    const paint = (current: PMNode) => {
      const alt = String(current.attrs.alt ?? "");
      const decorative = current.attrs.decorative === true;
      const shown = preview(String(current.attrs.mediaId ?? ""));
      if (shown) {
        img.src = shown.src;
        img.width = shown.width;
        img.height = shown.height;
        img.hidden = false;
      } else {
        img.removeAttribute("src");
        img.hidden = true;
      }
      img.alt = decorative ? "" : alt;
      dom.dataset.ready = figureReady({ alt, decorative }) && shown ? "true" : "false";
      note.textContent = !shown
        ? "This image is not available to this work. Choose another image."
        : decorative
          ? "Decorative image: readers' screen readers skip it."
          : alt.trim()
            ? `Alternative text: ${alt}`
            : "Alternative text missing: add it (Image button) before publishing.";
    };
    paint(node);

    return {
      dom,
      contentDOM: caption,
      update: (updated: PMNode) => {
        if (updated.type !== node.type) return false;
        paint(updated);
        return true;
      },
      // Changes to the image and note are the view's own, not edits of the document.
      ignoreMutation: (mutation: ViewMutationRecord) =>
        mutation.type !== "selection" && !caption.contains(mutation.target),
    };
  };
}
