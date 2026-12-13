import { Mark, Node, mergeAttributes, type Extensions } from "@tiptap/core";
import { Dropcursor, Gapcursor, Placeholder, UndoRedo } from "@tiptap/extensions";
import { TextSelection } from "@tiptap/pm/state";
import { isSafeHref } from "@/lib/content/doc/model";
import { figureNodeView, type FigurePreview } from "./figure-view";

/**
 * TipTap extensions for the literary document model (src/lib/content/doc/model.ts). The node
 * and mark names and content rules here must match that allow-list exactly; a unit test keeps
 * the two in step. Input and paste rules are disabled in the editor, so nothing the author
 * types is rewritten (no smart quotes, no Markdown shortcuts; CLAUDE.md rule 2).
 */

const Doc = Node.create({ name: "doc", topNode: true, content: "block+" });
const Text = Node.create({ name: "text", group: "inline" });

const Paragraph = Node.create({
  name: "paragraph",
  group: "block",
  content: "inline*",
  priority: 1000,
  parseHTML: () => [{ tag: "p" }],
  renderHTML: ({ HTMLAttributes }) => ["p", HTMLAttributes, 0],
  addCommands() {
    return {
      setParagraph:
        () =>
        ({ commands }) =>
          commands.setNode(this.name),
    };
  },
});

const Heading = Node.create({
  name: "heading",
  group: "block",
  content: "inline*",
  defining: true,
  addAttributes: () => ({
    level: { default: 2, rendered: false },
  }),
  parseHTML: () => [
    { tag: "h2", attrs: { level: 2 } },
    { tag: "h3", attrs: { level: 3 } },
  ],
  renderHTML: ({ node, HTMLAttributes }) => [
    `h${node.attrs.level === 3 ? 3 : 2}`,
    HTMLAttributes,
    0,
  ],
  addCommands() {
    return {
      toggleLiteraryHeading:
        (level: 2 | 3) =>
        ({ commands }) =>
          commands.toggleNode(this.name, "paragraph", { level }),
    };
  },
});

/**
 * Verse keeps its text exactly. `whitespace: "pre"` stops ProseMirror collapsing spaces;
 * `code: true` makes Enter insert a line feed (a blank line starts a new stanza) and makes
 * pasting insert the clipboard's plain text unchanged. Mod-Enter leaves the verse block.
 */
const Verse = Node.create({
  name: "verse",
  group: "block",
  content: "text*",
  marks: "bold italic",
  code: true,
  whitespace: "pre",
  defining: true,
  parseHTML: () => [{ tag: "div[data-type='verse']", preserveWhitespace: "full" }],
  renderHTML: ({ HTMLAttributes }) => [
    "div",
    mergeAttributes(HTMLAttributes, { "data-type": "verse", class: "verse" }),
    0,
  ],
  addCommands() {
    return {
      toggleVerse:
        () =>
        ({ commands }) =>
          commands.toggleNode(this.name, "paragraph"),
    };
  },
  addKeyboardShortcuts() {
    return {
      "Mod-Enter": ({ editor }) => {
        const { $from } = editor.state.selection;
        if ($from.parent.type.name !== this.name) return false;
        const after = $from.after();
        return editor
          .chain()
          .insertContentAt(after, { type: "paragraph" })
          .command(({ tr }) => {
            tr.setSelection(TextSelection.create(tr.doc, after + 1));
            return true;
          })
          .run();
      },
    };
  },
});

function wrapper(name: string, content: string, label: string) {
  return Node.create({
    name,
    group: "block",
    content,
    defining: true,
    parseHTML: () => [{ tag: `div[data-type='${name}']` }],
    renderHTML: ({ HTMLAttributes }) => [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": name, class: name, "aria-label": label }),
      0,
    ],
  });
}

const Epigraph = wrapper("epigraph", "(paragraph | verse)+", "Epigraph");
const Dedication = wrapper("dedication", "paragraph+", "Dedication");

const PullQuote = Node.create({
  name: "pullQuote",
  group: "block",
  content: "inline*",
  defining: true,
  parseHTML: () => [{ tag: "aside[data-type='pullQuote']" }],
  renderHTML: ({ HTMLAttributes }) => [
    "aside",
    mergeAttributes(HTMLAttributes, { "data-type": "pullQuote", class: "pull-quote" }),
    0,
  ],
});

const SectionBreak = Node.create({
  name: "sectionBreak",
  group: "block",
  atom: true,
  selectable: true,
  parseHTML: () => [{ tag: "hr" }],
  renderHTML: () => ["hr", { class: "section-break", "aria-label": "Section break" }],
});

/**
 * FR-07: an image of the media library with alternative text and an optional caption (the
 * node's content). Images enter only through the editor's image picker; pasted HTML from
 * elsewhere never carries data-type="figure", so pasted images are still dropped.
 */
const Figure = Node.create({
  name: "figure",
  group: "block",
  content: "(text | hardBreak)*",
  marks: "bold italic link",
  defining: true,
  isolating: true,
  addAttributes: () => ({
    mediaId: {
      default: null,
      parseHTML: (element) => element.getAttribute("data-media-id"),
      renderHTML: (attributes) => ({ "data-media-id": String(attributes.mediaId ?? "") }),
    },
    alt: {
      default: "",
      parseHTML: (element) => element.getAttribute("data-alt") ?? "",
      renderHTML: (attributes) => ({ "data-alt": String(attributes.alt ?? "") }),
    },
    decorative: {
      default: false,
      parseHTML: (element) => element.getAttribute("data-decorative") === "true",
      renderHTML: (attributes) => ({ "data-decorative": String(Boolean(attributes.decorative)) }),
    },
  }),
  parseHTML: () => [{ tag: "figure[data-type='figure']", contentElement: "figcaption" }],
  renderHTML: ({ HTMLAttributes }) => [
    "figure",
    { ...HTMLAttributes, "data-type": "figure", class: "editor-figure" },
    ["figcaption", 0],
  ],
});

const HardBreak = Node.create({
  name: "hardBreak",
  group: "inline",
  inline: true,
  selectable: false,
  parseHTML: () => [{ tag: "br" }],
  renderHTML: () => ["br"],
  addKeyboardShortcuts() {
    return { "Shift-Enter": () => this.editor.commands.insertContent({ type: this.name }) };
  },
});

const Footnote = Node.create({
  name: "footnote",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({
    note: {
      default: "",
      parseHTML: (element) => element.getAttribute("data-note") ?? "",
      renderHTML: (attributes) => ({ "data-note": String(attributes.note ?? "") }),
    },
  }),
  parseHTML: () => [{ tag: "sup[data-type='footnote']" }],
  renderHTML: ({ HTMLAttributes, node }) => [
    "sup",
    mergeAttributes(HTMLAttributes, {
      "data-type": "footnote",
      class: "footnote-ref",
      title: String(node.attrs.note ?? ""),
    }),
    "†",
  ],
});

const Bold = Mark.create({
  name: "bold",
  parseHTML: () => [{ tag: "strong" }, { tag: "b" }],
  renderHTML: () => ["strong", 0],
  addKeyboardShortcuts() {
    return { "Mod-b": () => this.editor.commands.toggleMark(this.name) };
  },
});

const Italic = Mark.create({
  name: "italic",
  parseHTML: () => [{ tag: "em" }, { tag: "i" }],
  renderHTML: () => ["em", 0],
  addKeyboardShortcuts() {
    return { "Mod-i": () => this.editor.commands.toggleMark(this.name) };
  },
});

const Link = Mark.create({
  name: "link",
  inclusive: false,
  addAttributes: () => ({ href: { default: null } }),
  parseHTML: () => [
    {
      tag: "a[href]",
      getAttrs: (element) => {
        const href = element.getAttribute("href") ?? "";
        return isSafeHref(href) ? { href } : false;
      },
    },
  ],
  renderHTML: ({ HTMLAttributes }) => [
    "a",
    { href: HTMLAttributes.href, rel: "noopener noreferrer nofollow" },
    0,
  ],
});

/** The schema only (no editing behaviour): used by tests and server-side conversion. */
export const schemaExtensions: Extensions = [
  Doc,
  Text,
  Paragraph,
  Heading,
  Verse,
  Epigraph,
  Dedication,
  PullQuote,
  SectionBreak,
  Figure,
  HardBreak,
  Footnote,
  Bold,
  Italic,
  Link,
];

/** Everything the editor uses. `figurePreview` shows each figure's image (FR-07). */
export function editorExtensions(placeholder: string, figurePreview?: FigurePreview): Extensions {
  const preview: FigurePreview = figurePreview ?? (() => null);
  return [
    ...schemaExtensions.map((extension) =>
      extension === Figure
        ? Figure.extend({ addNodeView: () => figureNodeView(preview) })
        : extension,
    ),
    UndoRedo,
    Gapcursor,
    Dropcursor,
    Placeholder.configure({ placeholder, includeChildren: false }),
  ];
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    literary: {
      setParagraph: () => ReturnType;
      toggleLiteraryHeading: (level: 2 | 3) => ReturnType;
      toggleVerse: () => ReturnType;
    };
  }
}
