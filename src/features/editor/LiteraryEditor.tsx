"use client";

import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { adminStyles } from "@/components/admin/styles";
import { question } from "@/components/admin/question";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as PMNode, Slice } from "@tiptap/pm/model";
import { NodeSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { createPortal } from "react-dom";
import { Glyph } from "@/components/ui/Glyph";
import {
  bold,
  expand,
  italic,
  link,
  picture,
  redo,
  shrink,
  undo,
} from "@/components/ui/icon-paths";
import { HISTORY_TAB, useWorkTabs } from "@/features/studio/WorkTabs";
import {
  keepUnsavedCopy,
  loadDraft,
  restoreRevision,
  saveDraft,
  type RevisionSummary,
} from "@/features/works/actions";
import type { WorkLang } from "@/features/works/schema";
import {
  canonicalJson,
  docToPlainText,
  isSafeHref,
  parseLiteraryDoc,
  type LiteraryDoc,
} from "@/lib/content/doc/model";
import { countWords } from "@/lib/content/reading-time";
import { AutosaveController, type AutosaveState } from "./autosave";
import {
  ConflictBanner,
  HistoryPanel,
  RecoveryBanner,
  StatusBar,
  buttonClass as button,
  primaryClass as primary,
} from "./EditorPanels";
import { editorExtensions } from "./extensions";
import { FigureImageList, FigurePanel } from "./FigurePanel";
import type { FigureImage } from "@/features/media/queries";
import { ToolbarMenu } from "./ToolbarMenu";
import { PasteFormattingDialog, type PasteChoice } from "./PasteFormattingDialog";
import { draftToOpen, followSave } from "./draft-on-return";
import { freshEditorState } from "./replace-content";
import { registerSignOutFlush } from "./sign-out-flush";
import { formattingAtRisk, normalizeLineEnds, type PasteRisk } from "./paste-formatting";
import { base64ToBytes, importRecoveryKey } from "./recovery-crypto";
import {
  claimRecoveryStore,
  deleteRecoveryCopy,
  readRecoveryCopy,
  recoveryAvailable,
  writeRecoveryCopy,
  type RecoveryCopy,
} from "./recovery-store";

/*
 * The literary editor (Phase 3 M2–M3). English interface; the text carries the work's
 * language (`lang`). Input and paste rules are off: what the author types or pastes is what
 * is stored.
 *
 * Saving (M3): autosave with a version check (autosave.ts); Save / Ctrl+S also records a
 * revision. Conflicts stop autosave until the author chooses; the version not chosen is kept
 * in the history. Unsaved text is also kept, encrypted, in this browser (recovery-store.ts)
 * until the server confirms it, and offered back after a crash or lost connection.
 */

/** A paste waiting for the author's choice: the clipboard text as copied, untransformed. */
type PasteRequest = {
  text: string;
  slice: Slice;
  doc: PMNode;
  risks: PasteRisk[];
  lines: number;
};

/** The tab that holds the editor (see the work's and the chapter's pages). */
export const WRITING_TAB = "writing";

type Panel = "link" | "footnote" | "image" | null;

type Props = {
  workId: string;
  /** Set when editing a chapter (M4): saves, history and recovery then apply to it. */
  sectionId?: string;
  userId: string;
  lang: WorkLang;
  initialTitle: string;
  initialDoc: LiteraryDoc;
  initialVersion: number;
  initialSavedAt: string;
  /** Base64 AES-256 key for local recovery, or null when it is unavailable. */
  recoveryKey: string | null;
  /** FR-07: images this work's figures may show (its own and shared ones). */
  images?: FigureImage[];
};

const field = adminStyles.field;

const RECOVERY_WRITE_DELAY_MS = 300;

function editorContent(doc: LiteraryDoc) {
  // The schema needs at least one block; an empty draft shows an empty paragraph.
  return doc.content && doc.content.length > 0
    ? doc
    : { type: "doc", content: [{ type: "paragraph" }] };
}

/** Comparable form of a title and document (key order and empty-draft shape ignored). */
function fingerprint(title: string, doc: unknown): string {
  const parsed = parseLiteraryDoc(doc);
  const blocks = parsed.ok ? (parsed.doc.content ?? []) : doc;
  const isEmptyParagraphOnly =
    Array.isArray(blocks) &&
    blocks.length === 1 &&
    canonicalJson(blocks[0]) === canonicalJson({ type: "paragraph" });
  return canonicalJson({ title, blocks: isEmptyParagraphOnly ? [] : blocks });
}

type Recovery =
  | { status: "checking" }
  | { status: "ready"; lostCopy?: boolean }
  | { status: "unavailable"; reason: string }
  | { status: "found"; copy: RecoveryCopy & { doc: LiteraryDoc }; olderBase: boolean };

export function LiteraryEditor({
  workId,
  sectionId,
  userId,
  lang,
  initialTitle,
  initialDoc,
  initialVersion,
  initialSavedAt,
  recoveryKey,
  images = [],
}: Props) {
  const [title, setTitleState] = useState(initialTitle);
  const titleRef = useRef(initialTitle);
  const [saveState, setSaveState] = useState<AutosaveState>({
    kind: "idle",
    savedAt: initialSavedAt,
  });
  const [recovery, setRecovery] = useState<Recovery>({ status: "checking" });
  const [conflictBusy, setConflictBusy] = useState(false);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [focusMode, setFocusMode] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const { confirm, confirmDialog } = useConfirm();
  const tabs = useWorkTabs();
  // Read by the figure view: the editor is created once, the list can change (FR-07).
  const [figureImages] = useState(() => new FigureImageList(images));
  useEffect(() => {
    figureImages.update(images);
  }, [figureImages, images]);
  const [revision, setRevision] = useState(0);
  const [pasteRequest, setPasteRequest] = useState<PasteRequest | null>(null);
  const [pasteError, setPasteError] = useState<string | null>(null);
  const textLang = lang === "mixed" ? undefined : lang;
  // Local recovery copies are kept per document: the work's own text or one chapter.
  const docId = sectionId ?? workId;
  const titleId = useId();
  const statusId = useId();

  const editorRef = useRef<Editor | null>(null);
  const controllerRef = useRef<AutosaveController | null>(null);
  const keyRef = useRef<CryptoKey | null>(null);
  const recoveryQueue = useRef<Promise<unknown>>(Promise.resolve());
  const recoveryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recoveryActive = useRef(false);

  /* ── Local recovery copies ─────────────────────────────────────────────────────────── */

  const enqueueRecovery = useCallback((operation: () => Promise<unknown>) => {
    recoveryQueue.current = recoveryQueue.current.then(operation).catch(() => {
      // A failed local write must never interrupt writing; autosave still runs.
    });
  }, []);

  const scheduleRecoveryWrite = useCallback(() => {
    if (!recoveryActive.current) return;
    if (recoveryTimer.current) clearTimeout(recoveryTimer.current);
    recoveryTimer.current = setTimeout(() => {
      recoveryTimer.current = null;
      enqueueRecovery(async () => {
        const controller = controllerRef.current;
        const editor = editorRef.current;
        const key = keyRef.current;
        if (!controller || !editor || !key || !controller.hasUnsavedChanges) return;
        await writeRecoveryCopy(
          key,
          userId,
          docId,
          { title: titleRef.current, doc: editor.getJSON() },
          controller.currentVersion,
          window.location.pathname,
        );
      });
    }, RECOVERY_WRITE_DELAY_MS);
  }, [enqueueRecovery, userId, docId]);

  const forgetRecoveryCopy = useCallback(() => {
    if (recoveryTimer.current) clearTimeout(recoveryTimer.current);
    recoveryTimer.current = null;
    if (recoveryActive.current) enqueueRecovery(() => deleteRecoveryCopy(docId));
  }, [enqueueRecovery, docId]);

  /* ── Editor and autosave ───────────────────────────────────────────────────────────── */

  const markChanged = useCallback(() => {
    setRevision((value) => value + 1);
    controllerRef.current?.change();
    scheduleRecoveryWrite();
  }, [scheduleRecoveryWrite]);

  const editor = useEditor({
    extensions: editorExtensions("Start writing…", figureImages.preview),
    content: editorContent(initialDoc),
    immediatelyRender: false,
    injectCSS: false,
    enableInputRules: false,
    enablePasteRules: false,
    editable: false, // enabled once any recovery copy has been checked
    editorProps: {
      // OI-27: a paste outside Verse that could lose formatting waits for the author's choice.
      handlePaste: (view, event, slice) => pasteGuardRef.current(view, event, slice),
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
    onUpdate: () => markChanged(),
  });
  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  /* ── Paste guard (OI-27) ───────────────────────────────────────────────────────────── */

  // Read through a ref: useEditor keeps the editorProps it was created with.
  const pasteGuardRef = useRef((view: EditorView, event: ClipboardEvent, slice: Slice): boolean => {
    // Inside Verse the clipboard's plain text is inserted exactly: nothing to ask.
    if (view.state.selection.$from.parent.type.spec.code) return false;
    const text = event.clipboardData?.getData("text/plain") ?? "";
    const risks = formattingAtRisk(text);
    if (risks.length === 0) return false; // ordinary paste: the editor's default
    const original = normalizeLineEnds(text);
    setPasteError(null);
    setPasteRequest({
      text: original,
      slice,
      doc: view.state.doc,
      risks,
      lines: original.replace(/\n$/, "").split("\n").length,
    });
    return true; // nothing is inserted until the author chooses
  });

  function choosePaste(choice: PasteChoice) {
    const request = pasteRequest;
    const view = editor?.view;
    if (!request || !view) return;
    if (choice === "cancel") {
      setPasteRequest(null); // focus returns to the editor once the dialog is gone (below)
      return;
    }
    if (view.state.doc !== request.doc) {
      setPasteError("The text changed while this question was open, so nothing was pasted.");
      return;
    }
    const { state } = view;
    const tr = state.tr;
    if (choice === "prose") {
      tr.replaceSelection(request.slice);
    } else {
      const verse = state.schema.nodes.verse!.create(null, state.schema.text(request.text));
      const matching = (doc: PMNode) => {
        let n = 0;
        doc.descendants((node) => {
          if (node.type.name === "verse" && node.textContent === request.text) n += 1;
        });
        return n;
      };
      const { $from, empty } = state.selection;
      if (empty && $from.parent.type.name === "paragraph" && $from.parent.content.size === 0) {
        tr.replaceRangeWith($from.before(), $from.after(), verse); // an empty line becomes the verse
      } else {
        tr.replaceSelectionWith(verse, false);
      }
      if (matching(tr.doc) !== matching(state.doc) + 1) {
        setPasteError(
          "A Verse block cannot be placed here (for example inside a heading or pull quote). " +
            "Cancel, move to an empty line and paste again, or paste as prose.",
        );
        return;
      }
    }
    closeHistory(tr); // one undo step reverses exactly this paste
    tr.setMeta("paste", true).setMeta("uiEvent", "paste").scrollIntoView();
    view.dispatch(tr);
    setPasteRequest(null);
  }

  // After the question closes, the caret goes back to the editor. This runs after the dialog
  // has been removed (closing a modal dialog moves focus itself, so focusing earlier is lost).
  const pasteWasOpen = useRef(false);
  useEffect(() => {
    if (pasteRequest) pasteWasOpen.current = true;
    else if (pasteWasOpen.current) {
      pasteWasOpen.current = false;
      editor?.view.focus();
    }
  }, [pasteRequest, editor]);

  useEffect(() => {
    const controller = new AutosaveController(
      {
        save: (mode, expectedVersion, content) => {
          const current = editorRef.current;
          if (content === undefined && !current) {
            return Promise.reject(new Error("Editor not ready"));
          }
          const sent = { title: titleRef.current, doc: content ?? current!.getJSON() };
          const doc = JSON.stringify(sent.doc);
          return followSave(
            docId,
            sent,
            saveDraft({ workId, sectionId, title: sent.title, doc, expectedVersion, mode }),
          );
        },
        capture: () => editorRef.current?.getJSON(),
        onState: setSaveState,
        onSaved: (seq) => {
          if (seq === controllerRef.current?.currentSeq) forgetRecoveryCopy();
        },
        isOnline: () => navigator.onLine,
      },
      initialVersion,
    );
    controllerRef.current = controller;
    const onOnline = () => controller.retry();
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("online", onOnline);
      // OI-43: leaving through an in-app link does not unload the page, so nothing warned
      // and the pending autosave was cancelled. Write the local copy now if one was due,
      // then send the unsaved change (close() never overwrites a conflict).
      const key = keyRef.current;
      const current = editorRef.current;
      if (recoveryTimer.current !== null) {
        clearTimeout(recoveryTimer.current);
        recoveryTimer.current = null;
        if (recoveryActive.current && key && current && controller.hasUnsavedChanges) {
          const copy = { title: titleRef.current, doc: current.getJSON() };
          const version = controller.currentVersion;
          const href = window.location.pathname;
          enqueueRecovery(() => writeRecoveryCopy(key, userId, docId, copy, version, href));
        }
      }
      controller.close();
      controllerRef.current = null;
    };
    // The controller lives for the page; later props never change for the same work.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  // OI-43 R3: before signing out, save now; if that fails, write the encrypted local copy now,
  // so the last words are neither lost nor written after sign-out has deleted the key. Waits
  // for the copy to be written or deleted, so the sign-out warning counts correctly.
  useEffect(
    () =>
      registerSignOutFlush(async () => {
        const controller = controllerRef.current;
        if (!controller) return;
        if (recoveryTimer.current !== null) {
          clearTimeout(recoveryTimer.current);
          recoveryTimer.current = null;
        }
        const saved = await controller.flush();
        const key = keyRef.current;
        const current = editorRef.current;
        if (!saved && recoveryActive.current && key && current && controller.hasUnsavedChanges) {
          const copy = { title: titleRef.current, doc: current.getJSON() };
          const version = controller.currentVersion;
          const href = window.location.pathname;
          enqueueRecovery(() => writeRecoveryCopy(key, userId, docId, copy, version, href));
        }
        await recoveryQueue.current;
      }),
    [enqueueRecovery, userId, docId],
  );

  const replaceText = useCallback((nextTitle: string, doc: LiteraryDoc) => {
    const current = editorRef.current;
    if (current) {
      // OI-43: a replacement starts a new editing session with an empty undo history, so Undo
      // can never step back across it and bring the replaced text back (which autosave would
      // then store). Not an update: nothing to save. The empty transaction refreshes the
      // toolbar (Undo is now unavailable).
      current.view.updateState(freshEditorState(current.state, editorContent(doc)));
      current.view.dispatch(
        current.state.tr.setMeta("addToHistory", false).setMeta("preventUpdate", true),
      );
    }
    titleRef.current = nextTitle;
    setTitleState(nextTitle);
    setRevision((value) => value + 1);
  }, []);

  // The page's own draft, as it is now. Read when an editor opens, and only then: a refresh of
  // the page (a cover, a description) brings a new copy of it, and must not start the check
  // below again while the author is writing.
  const pageDraft = useRef({
    title: initialTitle,
    doc: initialDoc,
    version: initialVersion,
    savedAt: initialSavedAt as string | null,
  });
  useEffect(() => {
    pageDraft.current = {
      title: initialTitle,
      doc: initialDoc,
      version: initialVersion,
      savedAt: initialSavedAt,
    };
  }, [initialTitle, initialDoc, initialVersion, initialSavedAt]);

  // Open with the newest draft (draft-on-return.ts), then check for a recovery copy, before
  // allowing edits, so a found copy is never overwritten.
  useEffect(() => {
    if (!editor) return;
    let cancelled = false;
    (async () => {
      setRecovery({ status: "checking" });
      const { draft, returning } = await draftToOpen(docId, pageDraft.current, () =>
        loadDraft(workId, sectionId),
      );
      if (cancelled) return;
      if (returning) {
        replaceText(draft.title, draft.doc);
        controllerRef.current?.reset(draft.version, draft.savedAt);
      }
      if (!recoveryKey || !recoveryAvailable()) {
        setRecovery({
          status: "unavailable",
          reason:
            "Local recovery is unavailable in this browser; autosave still protects your text.",
        });
        return;
      }
      try {
        keyRef.current = await importRecoveryKey(base64ToBytes(recoveryKey));
        await claimRecoveryStore(userId);
        const copy = await readRecoveryCopy(keyRef.current, userId, docId);
        if (cancelled) return;
        recoveryActive.current = true;
        if (copy && copy !== "unreadable") {
          const parsed = parseLiteraryDoc(copy.doc);
          if (!parsed.ok) {
            await deleteRecoveryCopy(docId);
          } else if (fingerprint(copy.title, parsed.doc) === fingerprint(draft.title, draft.doc)) {
            await deleteRecoveryCopy(docId); // identical to the saved draft
          } else {
            setRecovery({
              status: "found",
              copy: { ...copy, doc: parsed.doc },
              olderBase: copy.baseVersion !== draft.version,
            });
            return;
          }
        }
        // OI-43 R1: a copy that can't be opened (its key was deleted by signing out on another
        // device) is unrecoverable; say so rather than discarding it silently.
        setRecovery({ status: "ready", lostCopy: copy === "unreadable" });
      } catch {
        if (!cancelled) {
          setRecovery({
            status: "unavailable",
            reason:
              "Local recovery could not start in this browser; autosave still protects your text.",
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editor, recoveryKey, userId, docId, workId, sectionId, replaceText]);

  // Editing is allowed once there is no recovery decision pending.
  useEffect(() => {
    if (!editor) return;
    // emitUpdate: false — switching editing on is not a change to the text (it would otherwise
    // trigger an autosave and a recovery copy on every page load).
    editor.setEditable(recovery.status === "ready" || recovery.status === "unavailable", false);
  }, [editor, recovery.status]);

  const setTitle = (value: string) => {
    titleRef.current = value;
    setTitleState(value);
    markChanged();
  };

  // The page's heading follows the title as it is written.
  const setHeading = tabs?.setTitle;
  useEffect(() => setHeading?.(title), [setHeading, title]);

  /* ── Recovery decisions ────────────────────────────────────────────────────────────── */

  function restoreRecovered() {
    if (recovery.status !== "found") return;
    const { copy } = recovery;
    replaceText(copy.title, copy.doc);
    setRecovery({ status: "ready" });
    controllerRef.current?.adopt(copy.baseVersion);
    scheduleRecoveryWrite();
  }

  async function discardRecovered() {
    if (recovery.status !== "found") return;
    if (
      !(await confirm(
        question(
          "Discard the unsaved writing found on this device? This cannot be undone.",
          "Discard it",
          true,
        ),
      ))
    ) {
      return;
    }
    enqueueRecovery(() => deleteRecoveryCopy(docId));
    setRecovery({ status: "ready" });
  }

  /* ── Conflict decisions ────────────────────────────────────────────────────────────── */

  function keepMine() {
    setConflictError(null);
    controllerRef.current?.keepMine();
  }

  async function takeSavedVersion() {
    const current = editorRef.current;
    if (!current) return;
    setConflictBusy(true);
    setConflictError(null);
    try {
      const kept = await keepUnsavedCopy({
        workId,
        sectionId,
        title: titleRef.current,
        doc: JSON.stringify(current.getJSON()),
      });
      if ("error" in kept) throw new Error(kept.error);
      const draft = await loadDraft(workId, sectionId);
      if ("error" in draft) throw new Error(draft.error);
      replaceText(draft.title, draft.doc);
      controllerRef.current?.reset(draft.version, draft.savedAt);
      forgetRecoveryCopy();
      setHistoryRefresh((value) => value + 1);
    } catch (error) {
      setConflictError(
        error instanceof Error && error.message !== "Failed to fetch"
          ? error.message
          : "The connection failed, so nothing was changed. Try again.",
      );
    } finally {
      setConflictBusy(false);
    }
  }

  /* ── History ───────────────────────────────────────────────────────────────────────── */

  const restoreBlockedReason =
    saveState.kind === "saved" || saveState.kind === "idle"
      ? null
      : "Restoring is available once your changes are saved.";

  async function restoreFromHistory(item: RevisionSummary): Promise<string | null> {
    const controller = controllerRef.current;
    if (!controller) return "The editor is not ready.";
    try {
      const result = await restoreRevision({
        workId,
        sectionId,
        revisionId: item.id,
        expectedVersion: controller.currentVersion,
      });
      if (result.kind === "conflict") {
        return "This draft was changed in another window. Reload the page, then try again.";
      }
      if (result.kind === "error") return result.message;
      replaceText(result.title, result.doc);
      controller.reset(result.version, result.savedAt);
      forgetRecoveryCopy();
      setHistoryRefresh((value) => value + 1);
      return null;
    } catch {
      return "The connection failed, so nothing was restored. Try again.";
    }
  }

  /* ── Keyboard, leaving the page, focus mode ────────────────────────────────────────── */

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        controllerRef.current?.saveNow();
      } else if (
        event.key === "Escape" &&
        !event.isComposing &&
        // The text itself marks every Escape as handled, although it does nothing with it.
        (!event.defaultPrevented ||
          (event.target as Element | null)?.closest?.(".literary-editor-content")) &&
        focusMode &&
        !panel &&
        !pasteRequest &&
        // A confirmation takes Escape for itself.
        !document.querySelector("dialog[open]")
      ) {
        setFocusMode(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [focusMode, panel, pasteRequest]);

  const unsaved = saveState.kind !== "saved" && saveState.kind !== "idle";
  useEffect(() => {
    if (!unsaved) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [unsaved]);

  useEffect(() => {
    if (focusMode) editor?.commands.focus();
  }, [focusMode, editor]);

  // Word count follows the text without slowing typing (deferred).
  const deferredRevision = useDeferredValue(revision);
  const words = useMemo(() => {
    void deferredRevision;
    if (!editor) return 0;
    return countWords(docToPlainText(editor.getJSON() as LiteraryDoc), lang === "en" ? "en" : "ne");
  }, [editor, deferredRevision, lang]);

  const editable = recovery.status === "ready" || recovery.status === "unavailable";

  // The saved versions: in the page's History tab, or in the text's own column while focusing.
  const historyTab = tabs !== null && tabs.active === HISTORY_TAB && !focusMode;
  const historyPanel = (
    <HistoryPanel
      workId={workId}
      sectionId={sectionId}
      textLang={textLang}
      refreshKey={historyRefresh}
      restoreBlockedReason={restoreBlockedReason}
      onRestore={restoreFromHistory}
      onClose={() => (historyTab ? tabs.open(WRITING_TAB, true) : setHistoryOpen(false))}
    />
  );

  return (
    <div
      data-ready={editor && editable ? "" : undefined}
      data-focus-mode={focusMode ? "" : undefined}
      className="editor"
    >
      {confirmDialog}
      {historyTab && tabs.history ? createPortal(historyPanel, tabs.history) : null}
      <div className="editor-frame">
        {recovery.status === "ready" && recovery.lostCopy ? (
          <p role="status" data-testid="recovery-lost" className="studio-notice editor-notice">
            Unsaved writing that this device kept for this work could not be opened: the key that
            protected it no longer exists (for example after signing out on another device). It
            cannot be recovered and has been removed. The saved draft below is unchanged.
          </p>
        ) : null}
        {recovery.status === "found" ? (
          <RecoveryBanner
            writtenAt={recovery.copy.writtenAt}
            olderBase={recovery.olderBase}
            onRestore={restoreRecovered}
            onDiscard={() => void discardRecovered()}
          />
        ) : null}
        {saveState.kind === "conflict" ? (
          <ConflictBanner
            serverSavedAt={saveState.serverSavedAt}
            busy={conflictBusy}
            error={conflictError}
            onKeepMine={keepMine}
            onUseSaved={() => void takeSavedVersion()}
          />
        ) : null}

        <Toolbar
          // Made anew once writing is allowed: switching that on is not an update, so the tools
          // would otherwise stay off until the first press in the text.
          key={editable ? "ready" : "waiting"}
          editor={editable ? editor : null}
          focusMode={focusMode}
          onToggleFocus={() => setFocusMode((value) => !value)}
          panel={panel}
          onPanel={setPanel}
        />
        {/* Everything below the toolbar, in its own box: the status bar sticks to the bottom of
            this box only, so it can never rise over the sticky toolbar and cover Save or the
            toolbar's buttons (WCAG 2.5.8; Admin auth 49814449302). */}
        <div className="editor-page">
          <div className="editor-column">
            {editor && panel === "link" ? (
              <LinkPanel editor={editor} onClose={() => setPanel(null)} />
            ) : null}
            {editor && panel === "footnote" ? (
              <FootnotePanel editor={editor} onClose={() => setPanel(null)} />
            ) : null}
            {editor && panel === "image" ? (
              <FigurePanel
                editor={editor}
                images={images}
                lang={lang}
                textLang={textLang}
                onClose={() => setPanel(null)}
              />
            ) : null}

            {/* As tall as the title (the box carries the same text, unseen): never cut off. */}
            <div className="editor-title" data-value={title} lang={textLang}>
              <textarea
                id={titleId}
                rows={1}
                value={title}
                maxLength={300}
                aria-label="Title"
                placeholder="Title"
                readOnly={!editable}
                onChange={(event) => setTitle(event.target.value.replace(/\r?\n/g, " "))}
                onKeyDown={(event) => {
                  // One line of text; Enter goes on to the writing (not while composing).
                  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  editor?.commands.focus("start");
                }}
              />
            </div>
            <EditorContent editor={editor} className="editor-text" />
            {pasteRequest ? (
              <PasteFormattingDialog
                risks={pasteRequest.risks}
                lines={pasteRequest.lines}
                error={pasteError}
                onChoose={choosePaste}
              />
            ) : null}
            {historyOpen && !historyTab ? historyPanel : null}
          </div>

          <StatusBar
            statusId={statusId}
            words={words}
            state={saveState}
            recoveryNote={recovery.status === "unavailable" ? recovery.reason : null}
            canSave={Boolean(editor) && editable && saveState.kind !== "conflict"}
            onSave={() => controllerRef.current?.saveNow()}
            onRetry={() => controllerRef.current?.retry()}
            historyOpen={historyOpen}
            onToggleHistory={() => {
              if (tabs && !focusMode) return tabs.open(HISTORY_TAB, true);
              setHistoryOpen((value) => !value);
              setHistoryRefresh((value) => value + 1);
            }}
          />
        </div>
      </div>
    </div>
  );
}

/** One icon button of the toolbar: its name is read out and shown on hover. */
function Tool({
  name,
  icon,
  keys,
  ...props
}: { name: string; icon: string; keys?: string } & ComponentProps<"button">) {
  return (
    <button
      type="button"
      className="editor-tool"
      aria-label={name}
      aria-keyshortcuts={keys}
      title={name}
      {...props}
    >
      <Glyph d={icon} className="site-icon" />
    </button>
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
  panel: Panel;
  onPanel: (panel: Panel) => void;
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
        figure: current.isActive("figure"),
        canFigure:
          current.isActive("figure") ||
          current.can().insertContent({
            type: "figure",
            attrs: { mediaId: "00000000-0000-4000-8000-000000000000", alt: "", decorative: false },
          }),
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

  const styles: {
    name: string;
    active: boolean;
    can?: boolean;
    apply: (editor: Editor) => void;
  }[] = [
    {
      name: "Paragraph",
      active: state?.paragraph ?? false,
      apply: (e) => e.chain().focus().setParagraph().run(),
    },
    {
      name: "Heading",
      active: state?.h2 ?? false,
      apply: (e) => e.chain().focus().toggleLiteraryHeading(2).run(),
    },
    {
      name: "Subheading",
      active: state?.h3 ?? false,
      apply: (e) => e.chain().focus().toggleLiteraryHeading(3).run(),
    },
    {
      name: "Epigraph",
      active: state?.epigraph ?? false,
      can: state?.canEpigraph,
      apply: (e) => e.chain().focus().toggleWrap("epigraph").run(),
    },
    {
      name: "Dedication",
      active: state?.dedication ?? false,
      can: state?.canDedication,
      apply: (e) => e.chain().focus().toggleWrap("dedication").run(),
    },
    {
      name: "Pull quote",
      active: state?.pullQuote ?? false,
      apply: (e) => e.chain().focus().toggleNode("pullQuote", "paragraph").run(),
    },
  ];
  const toggle = (name: Exclude<Panel, null>) => () => onPanel(panel === name ? null : name);

  return (
    <div role="toolbar" aria-label="Formatting" className="editor-toolbar">
      <ToolbarMenu label={styles.find((style) => style.active)?.name ?? "Style"}>
        {styles.map((style) => (
          <button
            key={style.name}
            type="button"
            disabled={disabled || style.can === false}
            aria-pressed={style.active}
            onClick={run(style.apply)}
          >
            {style.name}
          </button>
        ))}
      </ToolbarMenu>
      <button
        type="button"
        className="editor-tool"
        disabled={disabled}
        aria-pressed={state?.verse ?? false}
        onClick={run((e) => e.chain().focus().toggleVerse().run())}
        title="Verse keeps every space and line break. Ctrl+Enter leaves the verse."
      >
        Verse
      </button>
      <Tool
        name="Bold"
        icon={bold}
        keys="Control+B"
        disabled={disabled || !state?.canBold}
        aria-pressed={state?.bold ?? false}
        onClick={run((e) => e.chain().focus().toggleMark("bold").run())}
      />
      <Tool
        name="Italic"
        icon={italic}
        keys="Control+I"
        disabled={disabled || !state?.canItalic}
        aria-pressed={state?.italic ?? false}
        onClick={run((e) => e.chain().focus().toggleMark("italic").run())}
      />
      <Tool
        name="Link"
        icon={link}
        disabled={disabled || (!state?.canLink && !state?.link)}
        aria-pressed={state?.link ?? false}
        aria-expanded={panel === "link"}
        onClick={toggle("link")}
      />
      <Tool
        name="Image"
        icon={picture}
        disabled={disabled || !state?.canFigure}
        aria-pressed={state?.figure ?? false}
        aria-expanded={panel === "image"}
        onClick={toggle("image")}
        title="Insert an image from this work's media, or edit the selected image"
      />
      <ToolbarMenu label="More">
        <button
          type="button"
          disabled={disabled || !state?.canFootnote}
          onClick={toggle("footnote")}
        >
          Footnote
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={run((e) => e.chain().focus().insertContent({ type: "sectionBreak" }).run())}
        >
          Section break
        </button>
      </ToolbarMenu>
      <Tool
        name="Undo"
        icon={undo}
        keys="Control+Z"
        disabled={disabled || !state?.canUndo}
        onClick={run((e) => e.chain().focus().undo().run())}
      />
      <Tool
        name="Redo"
        icon={redo}
        keys="Control+Shift+Z"
        disabled={disabled || !state?.canRedo}
        onClick={run((e) => e.chain().focus().redo().run())}
      />
      <button
        type="button"
        className="editor-tool editor-focus"
        aria-pressed={focusMode}
        onClick={onToggleFocus}
        title={focusMode ? "Back to the page (Esc)" : "Only the text, in the whole window"}
      >
        <Glyph d={focusMode ? shrink : expand} className="site-icon" />
        {focusMode ? "Exit focus" : "Focus"}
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
      className="editor-panel flex flex-wrap items-end gap-2"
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
      className="editor-panel space-y-2"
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
