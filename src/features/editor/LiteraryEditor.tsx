"use client";

import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { saveDraft } from "@/features/works/actions";
import type { WorkLang } from "@/features/works/schema";
import { docToPlainText, isSafeHref, type LiteraryDoc } from "@/lib/content/doc/model";
import { countWords } from "@/lib/content/reading-time";
import { editorExtensions } from "./extensions";

/*
 * The literary editor (Phase 3 M2). English interface; the text itself carries the work's
 * language (`lang`), so Nepali renders in Noto Serif Devanagari and spell-checks as Nepali.
 * Input and paste rules are off: what the author types or pastes is what is stored.
 * Saving is manual here (button or Ctrl/⌘+S); autosave, conflict checks, local recovery and
 * revisions arrive in milestone 3.
 */

type Props = {
  workId: string;
  lang: WorkLang;
  initialTitle: string;
  initialDoc: LiteraryDoc;
};

type SaveState =
  | { kind: "saved"; at: string | null }
  | { kind: "dirty" }
  | { kind: "saving" }
  | { kind: "error"; message: string };

const timeFormat = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const numberFormat = new Intl.NumberFormat("en-GB");

const button =
  "inline-flex min-h-9 min-w-9 items-center justify-center rounded px-2 text-sm " +
  "hover:bg-surface aria-pressed:bg-ink aria-pressed:text-paper disabled:opacity-40 " +
  "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sepia-text";
const primary =
  "inline-flex min-h-10 items-center justify-center rounded bg-ink px-4 text-sm font-medium " +
  "text-paper hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 " +
  "focus-visible:outline-offset-2 focus-visible:outline-sepia-text";
const field =
  "block w-full rounded border border-parchment bg-paper px-3 py-2 text-ink " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sepia-text";

function initialContent(doc: LiteraryDoc) {
  // The schema needs at least one block; a new draft starts with an empty paragraph.
  return doc.content && doc.content.length > 0
    ? doc
    : { type: "doc", content: [{ type: "paragraph" }] };
}

export function LiteraryEditor({ workId, lang, initialTitle, initialDoc }: Props) {
  const [title, setTitle] = useState(initialTitle);
  const [save, setSave] = useState<SaveState>({ kind: "saved", at: null });
  const [focusMode, setFocusMode] = useState(false);
  const [panel, setPanel] = useState<"link" | "footnote" | null>(null);
  const [revision, setRevision] = useState(0);
  const [, startSaving] = useTransition();
  const textLang = lang === "mixed" ? undefined : lang;
  const titleId = useId();
  const statusId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  const editor = useEditor({
    extensions: editorExtensions("Start writing…"),
    content: initialContent(initialDoc),
    immediatelyRender: false,
    injectCSS: false,
    enableInputRules: false,
    enablePasteRules: false,
    editorProps: {
      attributes: {
        class: "literary-editor-content font-body",
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": titleId,
        "aria-describedby": statusId,
        spellcheck: "true",
        ...(textLang ? { lang: textLang } : {}),
      },
    },
    onUpdate: () => {
      setRevision((value) => value + 1);
      setSave({ kind: "dirty" });
    },
  });

  // Word count follows the text without slowing typing (deferred).
  const deferredRevision = useDeferredValue(revision);
  const words = useMemo(() => {
    void deferredRevision;
    if (!editor) return 0;
    return countWords(docToPlainText(editor.getJSON() as LiteraryDoc), lang === "en" ? "en" : "ne");
  }, [editor, deferredRevision, lang]);

  const doSave = useCallback(() => {
    if (!editor || save.kind === "saving") return;
    const doc = JSON.stringify(editor.getJSON());
    setSave({ kind: "saving" });
    startSaving(async () => {
      const result = await saveDraft({ workId, title, doc });
      setSave(
        result.ok
          ? { kind: "saved", at: result.savedAt }
          : { kind: "error", message: result.error },
      );
    });
  }, [editor, save.kind, title, workId]);

  // Ctrl/⌘+S saves; Escape leaves distraction-free mode.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        doSave();
      } else if (event.key === "Escape" && focusMode && !panel) {
        setFocusMode(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [doSave, focusMode, panel]);

  // Warn before leaving with unsaved text.
  const unsaved = save.kind === "dirty" || save.kind === "error";
  useEffect(() => {
    if (!unsaved) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [unsaved]);

  useEffect(() => {
    if (focusMode) editor?.commands.focus();
  }, [focusMode, editor]);

  const status =
    save.kind === "saving"
      ? "Saving…"
      : save.kind === "dirty"
        ? "Unsaved changes"
        : save.kind === "error"
          ? save.message
          : save.at
            ? `Saved at ${timeFormat.format(new Date(save.at))}`
            : "No changes yet";

  return (
    <div
      ref={rootRef}
      data-ready={editor ? "" : undefined}
      data-focus-mode={focusMode ? "" : undefined}
      className={focusMode ? "fixed inset-0 z-50 overflow-y-auto bg-paper px-4 py-6" : "space-y-4"}
    >
      <div className={focusMode ? "mx-auto max-w-3xl space-y-4" : "space-y-4"}>
        <Toolbar
          editor={editor}
          focusMode={focusMode}
          onToggleFocus={() => setFocusMode((value) => !value)}
          panel={panel}
          onPanel={setPanel}
        />
        {editor && panel === "link" ? (
          <LinkPanel editor={editor} onClose={() => setPanel(null)} />
        ) : null}
        {editor && panel === "footnote" ? (
          <FootnotePanel editor={editor} onClose={() => setPanel(null)} />
        ) : null}

        <label className="block">
          <span className="sr-only">Title</span>
          <input
            id={titleId}
            className="block w-full border-0 border-b border-parchment bg-transparent pb-2 font-display text-3xl text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sepia-text"
            value={title}
            lang={textLang}
            maxLength={300}
            aria-label="Title"
            onChange={(event) => {
              setTitle(event.target.value);
              setSave({ kind: "dirty" });
            }}
          />
        </label>

        <div className="mx-auto max-w-[42rem] text-lg">
          <EditorContent editor={editor} />
        </div>

        <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-parchment bg-paper py-3 text-sm">
          <p id={statusId} className="text-ink-muted">
            <span data-testid="word-count">
              {numberFormat.format(words)} {words === 1 ? "word" : "words"}
            </span>
            <span aria-hidden="true"> · </span>
            <span
              role="status"
              data-testid="save-status"
              className={save.kind === "error" ? "font-medium text-danger" : undefined}
            >
              {status}
            </span>
          </p>
          <button
            type="button"
            className={primary}
            onClick={doSave}
            disabled={!editor || save.kind === "saving"}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

function Toolbar({
  editor,
  focusMode,
  onToggleFocus,
  panel,
  onPanel,
}: {
  editor: Editor | null;
  focusMode: boolean;
  onToggleFocus: () => void;
  panel: "link" | "footnote" | null;
  onPanel: (panel: "link" | "footnote" | null) => void;
}) {
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      if (!current) return null;
      return {
        paragraph:
          current.isActive("paragraph") &&
          !current.isActive("epigraph") &&
          !current.isActive("dedication"),
        h2: current.isActive("heading", { level: 2 }),
        h3: current.isActive("heading", { level: 3 }),
        verse: current.isActive("verse"),
        epigraph: current.isActive("epigraph"),
        dedication: current.isActive("dedication"),
        pullQuote: current.isActive("pullQuote"),
        bold: current.isActive("bold"),
        italic: current.isActive("italic"),
        link: current.isActive("link"),
        canBold: current.can().toggleMark("bold"),
        canItalic: current.can().toggleMark("italic"),
        canLink: current.can().setMark("link", { href: "https://example.org" }),
        canFootnote: current.can().insertContent({ type: "footnote", attrs: { note: "x" } }),
        canEpigraph: current.can().toggleWrap("epigraph") || current.isActive("epigraph"),
        canDedication: current.can().toggleWrap("dedication") || current.isActive("dedication"),
        canUndo: current.can().undo(),
        canRedo: current.can().redo(),
      };
    },
  });

  const run = (action: (editor: Editor) => void) => () => {
    if (editor) action(editor);
  };
  const disabled = !editor || !state;

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="sticky top-0 z-10 flex flex-wrap items-center gap-1 border-b border-parchment bg-paper py-2"
    >
      <button
        type="button"
        className={button}
        disabled={disabled}
        aria-pressed={state?.paragraph ?? false}
        onClick={run((e) => e.chain().focus().setParagraph().run())}
      >
        Paragraph
      </button>
      <button
        type="button"
        className={button}
        disabled={disabled}
        aria-pressed={state?.h2 ?? false}
        onClick={run((e) => e.chain().focus().toggleLiteraryHeading(2).run())}
      >
        Heading
      </button>
      <button
        type="button"
        className={button}
        disabled={disabled}
        aria-pressed={state?.h3 ?? false}
        onClick={run((e) => e.chain().focus().toggleLiteraryHeading(3).run())}
      >
        Subheading
      </button>
      <button
        type="button"
        className={button}
        disabled={disabled}
        aria-pressed={state?.verse ?? false}
        onClick={run((e) => e.chain().focus().toggleVerse().run())}
        title="Verse keeps every space and line break. Ctrl+Enter leaves the verse."
      >
        Verse
      </button>
      <button
        type="button"
        className={button}
        disabled={disabled || !state?.canEpigraph}
        aria-pressed={state?.epigraph ?? false}
        onClick={run((e) => e.chain().focus().toggleWrap("epigraph").run())}
      >
        Epigraph
      </button>
      <button
        type="button"
        className={button}
        disabled={disabled || !state?.canDedication}
        aria-pressed={state?.dedication ?? false}
        onClick={run((e) => e.chain().focus().toggleWrap("dedication").run())}
      >
        Dedication
      </button>
      <button
        type="button"
        className={button}
        disabled={disabled}
        aria-pressed={state?.pullQuote ?? false}
        onClick={run((e) => e.chain().focus().toggleNode("pullQuote", "paragraph").run())}
      >
        Pull quote
      </button>
      <button
        type="button"
        className={button}
        disabled={disabled}
        onClick={run((e) => e.chain().focus().insertContent({ type: "sectionBreak" }).run())}
      >
        Section break
      </button>
      <span className="mx-1 h-6 w-px bg-parchment" aria-hidden="true" />
      <button
        type="button"
        className={`${button} font-bold`}
        disabled={disabled || !state?.canBold}
        aria-pressed={state?.bold ?? false}
        aria-keyshortcuts="Control+B"
        onClick={run((e) => e.chain().focus().toggleMark("bold").run())}
      >
        Bold
      </button>
      <button
        type="button"
        className={`${button} italic`}
        disabled={disabled || !state?.canItalic}
        aria-pressed={state?.italic ?? false}
        aria-keyshortcuts="Control+I"
        onClick={run((e) => e.chain().focus().toggleMark("italic").run())}
      >
        Italic
      </button>
      <button
        type="button"
        className={button}
        disabled={disabled || (!state?.canLink && !state?.link)}
        aria-pressed={state?.link ?? false}
        aria-expanded={panel === "link"}
        onClick={() => onPanel(panel === "link" ? null : "link")}
      >
        Link
      </button>
      <button
        type="button"
        className={button}
        disabled={disabled || !state?.canFootnote}
        aria-expanded={panel === "footnote"}
        onClick={() => onPanel(panel === "footnote" ? null : "footnote")}
      >
        Footnote
      </button>
      <span className="mx-1 h-6 w-px bg-parchment" aria-hidden="true" />
      <button
        type="button"
        className={button}
        disabled={disabled || !state?.canUndo}
        aria-keyshortcuts="Control+Z"
        onClick={run((e) => e.chain().focus().undo().run())}
      >
        Undo
      </button>
      <button
        type="button"
        className={button}
        disabled={disabled || !state?.canRedo}
        aria-keyshortcuts="Control+Shift+Z"
        onClick={run((e) => e.chain().focus().redo().run())}
      >
        Redo
      </button>
      <span className="grow" />
      <button type="button" className={button} aria-pressed={focusMode} onClick={onToggleFocus}>
        {focusMode ? "Exit distraction-free (Esc)" : "Distraction-free"}
      </button>
    </div>
  );
}

function LinkPanel({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const current = editor.getAttributes("link").href as string | undefined;
  const [href, setHref] = useState(current ?? "https://");
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();

  return (
    <form
      className="flex flex-wrap items-end gap-2 rounded border border-parchment p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isSafeHref(href)) {
          setError(
            "Use a web address starting with https:// or http://, a mailto: address, or a site path starting with /.",
          );
          return;
        }
        editor.chain().focus().extendMarkRange("link").setMark("link", { href }).run();
        onClose();
      }}
    >
      <label htmlFor={inputId} className="grow text-sm">
        Link address
        <input
          id={inputId}
          className={`${field} mt-1`}
          value={href}
          onChange={(event) => setHref(event.target.value)}
          inputMode="url"
          spellCheck={false}
          // The address field is why the panel was opened.
          autoFocus
        />
      </label>
      <button type="submit" className={primary}>
        Apply
      </button>
      {current ? (
        <button
          type="button"
          className={button}
          onClick={() => {
            editor.chain().focus().extendMarkRange("link").unsetMark("link").run();
            onClose();
          }}
        >
          Remove link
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
      <p role="alert" className="w-full text-sm text-danger">
        {error}
      </p>
    </form>
  );
}

function FootnotePanel({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const selection = editor.state.selection;
  const editing =
    selection instanceof NodeSelection && selection.node.type.name === "footnote"
      ? String(selection.node.attrs.note ?? "")
      : null;
  const [note, setNote] = useState(editing ?? "");
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();

  return (
    <form
      className="space-y-2 rounded border border-parchment p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (note.trim().length === 0) {
          setError("Write the footnote text first.");
          return;
        }
        if (editing !== null) {
          editor.chain().focus().updateAttributes("footnote", { note }).run();
        } else {
          editor.chain().focus().insertContent({ type: "footnote", attrs: { note } }).run();
        }
        onClose();
      }}
    >
      <label htmlFor={inputId} className="block text-sm">
        {editing !== null ? "Edit footnote" : "Footnote text"}
        <textarea
          id={inputId}
          className={`${field} mt-1 min-h-24`}
          value={note}
          maxLength={2000}
          lang={(editor.options.editorProps.attributes as Record<string, string> | undefined)?.lang}
          onChange={(event) => setNote(event.target.value)}
          // The note field is why the panel was opened.
          autoFocus
        />
      </label>
      <div className="flex gap-2">
        <button type="submit" className={primary}>
          {editing !== null ? "Update footnote" : "Insert footnote"}
        </button>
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
